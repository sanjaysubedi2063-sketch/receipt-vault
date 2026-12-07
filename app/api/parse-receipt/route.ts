import { NextResponse } from 'next/server'
import { GoogleGenAI, Type } from '@google/genai'
import { createClient } from '@/lib/supabase/server'

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! })

const ALLOWED_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'application/pdf',
])

const MAX_FILE_BYTES = 10 * 1024 * 1024 // 10 MB

const rateLimitMap = new Map<string, { count: number; resetAt: number }>()

function checkRateLimit(userId: string): boolean {
  const now = Date.now()
  const windowMs = 10 * 60 * 1000
  const entry = rateLimitMap.get(userId)

  if (!entry || now > entry.resetAt) {
    rateLimitMap.set(userId, { count: 1, resetAt: now + windowMs })
    return true
  }

  if (entry.count >= 15) return false
  entry.count += 1
  return true
}

export async function POST(req: Request) {
  try {
    const supabase = await createClient()
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser()

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized. Please log in.' }, { status: 401 })
    }

    if (!checkRateLimit(user.id)) {
      return NextResponse.json(
        { error: 'Too many receipt scans. Please wait a few minutes and try again.' },
        { status: 429 }
      )
    }

    const formData = await req.formData()
    const file = formData.get('file') as File | null

    if (!file) {
      return NextResponse.json({ error: 'No file provided.' }, { status: 400 })
    }

    if (!ALLOWED_TYPES.has(file.type)) {
      return NextResponse.json(
        { error: 'Unsupported file type. Upload a JPG, PNG, WEBP, HEIC, or PDF.' },
        { status: 400 }
      )
    }

    if (file.size > MAX_FILE_BYTES) {
      return NextResponse.json(
        { error: 'File exceeds the 10 MB limit. Please upload a smaller image or PDF.' },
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
        `Extract receipt or tax invoice details from this document and return valid JSON.
Rules:
1. Date Conversion: If the document shows a Nepali Bikram Sambat (BS) date (e.g., year 2080-2090 like 2083/08/12 or 08/12/2083), convert it accurately to the Gregorian (AD) date in YYYY-MM-DD format. If no date is readable, use ${todayAD}.
2. Currency: Detect the currency code (e.g., NPR for Rs., USD for $, INR for Rs/INR). Default to NPR if it is a Nepali store/institution, otherwise USD.
3. Nepali PAN / VAT & Tax Split:
   - Extract the seller's 9-digit PAN or VAT registration number into seller_pan_vat (leave empty string if not shown).
   - Extract the invoice or bill number into invoice_number (leave empty string if not shown).
   - If the invoice separates Taxable Amount and VAT (typically 13% in Nepal), populate taxable_amount and vat_amount. If it is a non-VAT PAN bill or general receipt without separate VAT, set vat_amount to 0 and taxable_amount to total_amount.
4. Store Return / Exchange Window: If the receipt states a return or exchange window (e.g., "Exchange within 7 days", "14-day return policy", "30 days return"), set return_window_days to that integer number of days; otherwise set it to 0.
5. Warranty: If no explicit warranty period is printed, infer the standard manufacturer warranty in months (e.g., 12 for electronics/appliances, 24 for major appliances, 0 for tuition fees, groceries, restaurants, or services).`,
      ],
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            merchant_name: { type: Type.STRING },
            seller_pan_vat: {
              type: Type.STRING,
              description: 'Seller 9-digit PAN or VAT registration number if printed',
            },
            invoice_number: {
              type: Type.STRING,
              description: 'Bill or tax invoice number if printed',
            },
            purchase_date: {
              type: Type.STRING,
              description: 'Gregorian AD date in YYYY-MM-DD format',
            },
            taxable_amount: {
              type: Type.NUMBER,
              description: 'Subtotal before VAT',
            },
            vat_amount: {
              type: Type.NUMBER,
              description: 'VAT amount (e.g., 13% VAT on Nepali tax invoices, 0 if none)',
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
                  return_window_days: {
                    type: Type.INTEGER,
                    description: 'Store return or exchange window in days (0 if none)',
                  },
                  serial_number: { type: Type.STRING },
                },
                required: ['item_name', 'estimated_warranty_months', 'return_window_days'],
              },
            },
          },
          required: ['merchant_name', 'purchase_date', 'total_amount', 'currency', 'items'],
        },
      },
    })

    const parsed = JSON.parse(response.text || '{}')
    return NextResponse.json(parsed)
  } catch (error: unknown) {
    console.error('Receipt parse error:', error)
    return NextResponse.json(
      { error: 'Unable to process receipt right now. Please try again.' },
      { status: 500 }
    )
  }
}