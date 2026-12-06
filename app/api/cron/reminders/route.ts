import { NextResponse } from 'next/server'
import { GoogleGenAI, Type } from '@google/genai'
import { createClient } from '@/lib/supabase/server'

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! })

const ALLOWED_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'application/pdf',
]

export async function POST(req: Request) {
  try {
    // 1. Verify user is logged in before calling Gemini
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized. Please log in.' }, { status: 401 })
    }

    const formData = await req.formData()
    const file = formData.get('file') as File | null

    if (!file) {
      return NextResponse.json({ error: 'No file provided' }, { status: 400 })
    }

    if (!ALLOWED_TYPES.includes(file.type)) {
      return NextResponse.json(
        { error: 'Unsupported file type. Upload a JPG, PNG, WEBP, or PDF.' },
        { status: 400 }
      )
    }

    const arrayBuffer = await file.arrayBuffer()
    const base64Data = Buffer.from(arrayBuffer).toString('base64')
    const todayAD = new Date().toISOString().split('T')[0]

    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: [
        {
          inlineData: {
            data: base64Data,
            mimeType: file.type,
          },
        },
        `Extract receipt or invoice details from this document and return valid JSON.
Rules:
1. Date Conversion: If the document shows a Nepali Bikram Sambat (BS) date (e.g., year 2080–2090 like 2083/08/12 or 08/12/2083), convert it accurately to the Gregorian (AD) date in YYYY-MM-DD format. If no date is readable, use ${todayAD}.
2. Currency: Detect the currency code (e.g., NPR for Rs./रू, USD for $, INR for ₹). Default to NPR if it is a Nepali store/institution, otherwise USD.
3. Warranty: If no explicit warranty period is printed, infer the standard manufacturer warranty in months (e.g., 12 for electronics/appliances, 24 for major appliances, 0 for tuition fees, groceries, restaurants, or services).`,
      ],
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            merchant_name: { type: Type.STRING },
            purchase_date: {
              type: Type.STRING,
              description: 'Gregorian AD date in YYYY-MM-DD format',
            },
            total_amount: { type: Type.NUMBER },
            currency: { type: Type.STRING },
            category: { type: Type.STRING },
            items: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  item_name: { type: Type.STRING },
                  estimated_warranty_months: { type: Type.INTEGER },
                  serial_number: { type: Type.STRING },
                },
                required: ['item_name', 'estimated_warranty_months'],
              },
            },
          },
          required: ['merchant_name', 'purchase_date', 'total_amount', 'currency', 'items'],
        },
      },
    })

    return NextResponse.json(JSON.parse(response.text || '{}'))
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}