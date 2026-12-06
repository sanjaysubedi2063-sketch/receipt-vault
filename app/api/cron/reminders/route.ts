import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { Resend } from 'resend'

const resend = new Resend(process.env.RESEND_API_KEY!)

export async function GET(req: Request) {
  // Verify Vercel Cron authorization header
  const authHeader = req.headers.get('authorization')
  if (
    process.env.CRON_SECRET &&
    authHeader !== `Bearer ${process.env.CRON_SECRET}`
  ) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const supabaseAdmin = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    )

    // Find items expiring in exactly 30 days that haven't been reminded yet
    const targetDate = new Date()
    targetDate.setDate(targetDate.getDate() + 30)
    const targetDateStr = targetDate.toISOString().split('T')[0]

    const { data: expiringItems, error } = await supabaseAdmin
      .from('warranty_items')
      .select('id, user_id, item_name, warranty_expires_at, receipts(merchant_name)')
      .gt('warranty_months', 0)
      .eq('warranty_expires_at', targetDateStr)

    if (error) throw error
    if (!expiringItems || expiringItems.length === 0) {
      return NextResponse.json({ sent: 0, targetDate: targetDateStr })
    }

    let sentCount = 0
    for (const item of expiringItems) {
      const { data: userData } = await supabaseAdmin.auth.admin.getUserById(item.user_id)
      const email = userData?.user?.email
      if (!email) continue

      const merchant =
        (item.receipts as unknown as { merchant_name?: string } | null)?.merchant_name ||
        'your store'

      await resend.emails.send({
        from: 'Receipt & Warranty Vault <onboarding@resend.dev>',
        to: email,
        subject: `Warranty Expiring in 30 Days: ${item.item_name}`,
        html: `
          <div style="font-family: sans-serif; max-width: 520px; margin: 0 auto;">
            <h2>Warranty Expiration Notice</h2>
            <p>Your warranty for <strong>${item.item_name}</strong> (purchased from <strong>${merchant}</strong>) expires on <strong>${item.warranty_expires_at}</strong>—30 days from today.</p>
            <p>Check the item now for any defects so you can file a claim before coverage ends.</p>
            <p><a href="https://receipt-vault-liard.vercel.app/dashboard">Open Your Vault</a></p>
          </div>
        `,
      })
      sentCount += 1
    }

    return NextResponse.json({ sent: sentCount, targetDate: targetDateStr })
  } catch (error: unknown) {
    console.error('Cron reminder error:', error)
    return NextResponse.json({ error: 'Reminder job failed' }, { status: 500 })
  }
}