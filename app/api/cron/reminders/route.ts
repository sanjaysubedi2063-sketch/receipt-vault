import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { Resend } from 'resend'

const resend = new Resend(process.env.RESEND_API_KEY!)

interface ExpiringItemRow {
  id: string
  user_id: string
  item_name: string
  serial_number: string | null
  expires_at: string
  last_reminded_tier: number | null
  tier: 30 | 7 | 2 | 1
  kind: 'warranty' | 'return'
  merchant_name: string
}

function getTargetDateStr(daysFromNow: number): string {
  const d = new Date()
  d.setUTCDate(d.getUTCDate() + daysFromNow)
  return d.toISOString().split('T')[0]
}

export async function GET(req: Request) {
  const authHeader = req.headers.get('authorization')
  if (
    !process.env.CRON_SECRET ||
    authHeader !== `Bearer ${process.env.CRON_SECRET}`
  ) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const supabaseAdmin = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    )

    const tiers: Array<30 | 7 | 1> = [30, 7, 1]
    const matchedItems: ExpiringItemRow[] = []

    for (const tier of tiers) {
      const targetDateStr = getTargetDateStr(tier)

      const { data, error } = await supabaseAdmin
        .from('warranty_items')
        .select('id, user_id, item_name, serial_number, warranty_expires_at, last_reminded_tier, receipts(merchant_name)')
        .gt('warranty_months', 0)
        .eq('warranty_expires_at', targetDateStr)

      if (error) throw error

      for (const row of data || []) {
        // Skip if this exact tier alert was already sent
        if (row.last_reminded_tier === tier) continue

        const merchant =
          (row.receipts as unknown as { merchant_name?: string } | null)?.merchant_name ||
          'Unknown Store'

        matchedItems.push({
          id: row.id,
          user_id: row.user_id,
          item_name: row.item_name,
          serial_number: row.serial_number,
          expires_at: row.warranty_expires_at,
          last_reminded_tier: row.last_reminded_tier,
          tier,
          kind: 'warranty',
          merchant_name: merchant,
        })
      }
    }

    // Also alert 2 days before a store return window closes
    const returnTargetStr = getTargetDateStr(2)
    const { data: returnRows, error: returnErr } = await supabaseAdmin
      .from('warranty_items')
      .select('id, user_id, item_name, serial_number, return_expires_at, last_reminded_tier, receipts(merchant_name)')
      .gt('return_window_days', 0)
      .eq('return_expires_at', returnTargetStr)

    if (returnErr) throw returnErr

    for (const row of returnRows || []) {
      if (row.last_reminded_tier === 2) continue
      const merchant =
        (row.receipts as unknown as { merchant_name?: string } | null)?.merchant_name ||
        'Unknown Store'

      matchedItems.push({
        id: row.id,
        user_id: row.user_id,
        item_name: row.item_name,
        serial_number: row.serial_number,
        expires_at: row.return_expires_at,
        last_reminded_tier: row.last_reminded_tier,
        tier: 2,
        kind: 'return',
        merchant_name: merchant,
      })
    }

    if (matchedItems.length === 0) {
      return NextResponse.json({ emailsSent: 0, itemsReminded: 0 })
    }

    // Group items by user_id so each user receives one digest email per day
    const byUser = new Map<string, ExpiringItemRow[]>()
    for (const item of matchedItems) {
      const list = byUser.get(item.user_id) || []
      list.push(item)
      byUser.set(item.user_id, list)
    }

    let emailsSent = 0
    let itemsReminded = 0

    for (const [userId, userItems] of byUser.entries()) {
      const { data: userData } = await supabaseAdmin.auth.admin.getUserById(userId)
      const email = userData?.user?.email
      if (!email) continue

      // Sort most urgent first (1 day -> 7 days -> 30 days)
      userItems.sort((a, b) => a.tier - b.tier)

      const hasUrgent = userItems.some((i) => i.tier === 1)
      const subject =
        userItems.length === 1
          ? `${userItems[0].tier === 1 ? 'URGENT (Expires Tomorrow)' : `Expiring in ${userItems[0].tier} Days`}: ${userItems[0].item_name}`
          : `${hasUrgent ? 'URGENT: ' : ''}${userItems.length} Warranties Expiring Soon`

      const rowsHtml = userItems
        .map((item) => {
          const badgeColor =
            item.tier === 1
              ? '#dc2626'
              : item.kind === 'return'
                ? '#2563eb'
                : item.tier === 7
                  ? '#d97706'
                  : '#059669'
          const badgeText =
            item.kind === 'return'
              ? 'Return Window (2d)'
              : item.tier === 1
                ? 'Tomorrow (1d)'
                : `In ${item.tier} days`

          return `
            <tr>
              <td style="padding: 10px; border-bottom: 1px solid #e2e8f0;">
                <strong>${item.item_name}</strong>
                ${item.serial_number ? `<br><span style="font-size:12px;color:#64748b;">S/N: ${item.serial_number}</span>` : ''}
              </td>
              <td style="padding: 10px; border-bottom: 1px solid #e2e8f0;">${item.merchant_name}</td>
              <td style="padding: 10px; border-bottom: 1px solid #e2e8f0;">${item.expires_at}</td>
              <td style="padding: 10px; border-bottom: 1px solid #e2e8f0;">
                <span style="color: ${badgeColor}; font-weight: 600;">${badgeText}</span>
              </td>
            </tr>
          `
        })
        .join('')

      await resend.emails.send({
        from: 'Receipt & Warranty Vault <onboarding@resend.dev>',
        to: email,
        subject,
        html: `
          <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; color: #0f172a;">
            <h2 style="margin-bottom: 8px;">Warranty Expiration Digest</h2>
            <p style="color: #475569; font-size: 14px;">
              Inspect these items before coverage expires and download your proof of purchase from your vault if you need to file a claim.
            </p>
            <table style="width: 100%; border-collapse: collapse; margin: 16px 0; font-size: 14px; text-align: left;">
              <thead>
                <tr style="background: #f8fafc; border-bottom: 2px solid #cbd5e1;">
                  <th style="padding: 10px;">Item</th>
                  <th style="padding: 10px;">Store</th>
                  <th style="padding: 10px;">Expires</th>
                  <th style="padding: 10px;">Window</th>
                </tr>
              </thead>
              <tbody>${rowsHtml}</tbody>
            </table>
            <p style="margin-top: 20px;">
              <a href="https://vault.sanjaysubedi.com.np/dashboard"
                 style="background: #0f172a; color: #ffffff; padding: 10px 18px; border-radius: 6px; text-decoration: none; font-size: 14px;">
                Open Your Vault
              </a>
            </p>
          </div>
        `,
      })

      // Mark each alerted item with its tier so it won't fire twice
      for (const item of userItems) {
        await supabaseAdmin
          .from('warranty_items')
          .update({ last_reminded_tier: item.tier })
          .eq('id', item.id)
        itemsReminded += 1
      }

      emailsSent += 1
    }

    return NextResponse.json({ emailsSent, itemsReminded })
  } catch (error: unknown) {
    console.error('Cron reminder error:', error)
    return NextResponse.json({ error: 'Reminder job failed' }, { status: 500 })
  }
}
