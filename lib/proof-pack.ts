import { formatBsShort } from '@/lib/bikram-sambat'

export type ProofPackMode = 'claim' | 'resale'

export interface ProofPackInput {
  id: string
  itemName: string
  serialNumber?: string | null
  warrantyMonths: number
  warrantyExpiresAt: string
  notes?: string | null
  merchantName: string
  sellerPanVat?: string | null
  invoiceNumber?: string | null
  purchaseDate: string
  totalAmount: number
  currency: string
  category?: string | null
  paymentMethod?: string | null
  filePath?: string | null
}

export interface ProofPackOptions {
  mode: ProofPackMode
  servicePhone?: string
  redactTopPct: number
  redactBottomPct: number
  hidePriceInResale?: boolean
  hideSellerInResale?: boolean
}

export function maskSerial(serial?: string | null): string {
  const s = (serial || '').trim()
  if (!s) return 'Not recorded'
  if (s.length <= 4) return '••••'
  return `${s.slice(0, 3)}${'•'.repeat(Math.min(6, Math.max(3, s.length - 5)))}${s.slice(-2)}`
}

export function getWarrantyDaysLeft(expiresIso: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec((expiresIso || '').trim())
  if (!m) return 0
  const expUtc = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
  const now = new Date()
  const todayUtc = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())
  return Math.round((expUtc - todayUtc) / 86400000)
}

export function buildProofSummaryText(input: ProofPackInput, opts: ProofPackOptions): string {
  const bsPurchase = formatBsShort(input.purchaseDate)
  const bsExpiry = formatBsShort(input.warrantyExpiresAt)
  const daysLeft = getWarrantyDaysLeft(input.warrantyExpiresAt)
  const warrantyLine =
    input.warrantyMonths <= 0
      ? 'No warranty tracked'
      : daysLeft >= 0
        ? `Active (${daysLeft} days left · until ${bsExpiry ? `${bsExpiry} / ` : ''}${input.warrantyExpiresAt})`
        : `Expired (${Math.abs(daysLeft)} days ago · ${input.warrantyExpiresAt})`
  const amountStr = `${input.currency || 'NPR'} ${Math.round(input.totalAmount || 0).toLocaleString()}`

  if (opts.mode === 'claim') {
    const lines = [
      `WARRANTY CLAIM PACK — ${input.itemName}`,
      `Purchase Date: ${bsPurchase ? `${bsPurchase} (${input.purchaseDate})` : input.purchaseDate}`,
      `Amount Paid: ${amountStr}`,
      `Warranty: ${warrantyLine}`,
      `Seller: ${input.merchantName}`,
    ]
    if (input.sellerPanVat) lines.push(`Seller PAN/VAT: ${input.sellerPanVat}`)
    if (input.invoiceNumber) lines.push(`Invoice No: ${input.invoiceNumber}`)
    if (input.serialNumber) lines.push(`Serial No: ${input.serialNumber}`)
    if (opts.servicePhone?.trim()) lines.push(`Service Center: ${opts.servicePhone.trim()}`)
    lines.push('Original purchase receipt proof attached via ReceiptVault.')
    return lines.join('\n')
  }

  const lines = [
    `VERIFIED PURCHASE PROOF — ${input.itemName}`,
    `Bought On: ${bsPurchase ? `${bsPurchase} (${input.purchaseDate})` : input.purchaseDate}`,
  ]
  if (!opts.hidePriceInResale) lines.push(`Original Bill Price: ${amountStr}`)
  if (!opts.hideSellerInResale) lines.push(`Purchased From: ${input.merchantName}`)
  if (input.warrantyMonths > 0) lines.push(`Warranty Status: ${warrantyLine}`)
  if (input.serialNumber) lines.push(`Serial Verified: ${maskSerial(input.serialNumber)}`)
  lines.push('Personal info redacted for privacy. Original VAT/bill verifiable on meetup.')
  return lines.join('\n')
}

function loadImageFromBlob(blob: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob)
    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(url)
      resolve(img)
    }
    img.onerror = (e) => {
      URL.revokeObjectURL(url)
      reject(e)
    }
    img.src = url
  })
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.lineTo(x + w - r, y)
  ctx.quadraticCurveTo(x + w, y, x + w, y + r)
  ctx.lineTo(x + w, y + h - r)
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h)
  ctx.lineTo(x + r, y + h)
  ctx.quadraticCurveTo(x, y + h, x, y + h - r)
  ctx.lineTo(x, y + r)
  ctx.quadraticCurveTo(x, y, x + r, y)
  ctx.closePath()
}

function truncateText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text
  let out = text
  while (out.length > 3 && ctx.measureText(`${out}…`).width > maxWidth) {
    out = out.slice(0, -1)
  }
  return `${out}…`
}

export async function renderProofCard(
  input: ProofPackInput,
  receiptBlob: Blob | null,
  opts: ProofPackOptions
): Promise<{ dataUrl: string; blob: Blob }> {
  const W = 1080
  const H = 1440
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas 2D context unavailable')

  const isClaim = opts.mode === 'claim'
  const bsPurchase = formatBsShort(input.purchaseDate)
  const bsExpiry = formatBsShort(input.warrantyExpiresAt)
  const daysLeft = getWarrantyDaysLeft(input.warrantyExpiresAt)

  // Background
  ctx.fillStyle = '#f8fafc'
  ctx.fillRect(0, 0, W, H)

  // Header Banner
  const headerGrad = ctx.createLinearGradient(0, 0, W, 220)
  if (isClaim) {
    headerGrad.addColorStop(0, '#0f172a')
    headerGrad.addColorStop(1, '#065f46')
  } else {
    headerGrad.addColorStop(0, '#0f172a')
    headerGrad.addColorStop(1, '#3730a3')
  }
  ctx.fillStyle = headerGrad
  ctx.fillRect(0, 0, W, 225)

  // Mode Pill
  ctx.fillStyle = isClaim ? 'rgba(16, 185, 129, 0.22)' : 'rgba(129, 140, 248, 0.25)'
  drawRoundedRect(ctx, 48, 36, isClaim ? 330 : 490, 42, 21)
  ctx.fill()
  ctx.fillStyle = isClaim ? '#6ee7b7' : '#c7d2fe'
  ctx.font = 'bold 20px system-ui, -apple-system, sans-serif'
  ctx.fillText(
    isClaim ? 'WARRANTY CLAIM PACK' : 'VERIFIED RESALE PROOF • REDACTED',
    68,
    64
  )

  // Item Title
  ctx.fillStyle = '#ffffff'
  ctx.font = 'bold 42px system-ui, -apple-system, sans-serif'
  ctx.fillText(truncateText(ctx, input.itemName || 'Vault Item', W - 96), 48, 134)

  // Subtitle
  ctx.fillStyle = '#cbd5e1'
  ctx.font = '24px system-ui, -apple-system, sans-serif'
  const subText = isClaim
    ? `${input.merchantName}${input.invoiceNumber ? ` · Inv #${input.invoiceNumber}` : ''}`
    : opts.hideSellerInResale
      ? 'Original receipt verified in ReceiptVault'
      : `Bought from ${input.merchantName}`
  ctx.fillText(truncateText(ctx, subText, W - 96), 48, 182)

  // Metadata Card
  ctx.fillStyle = '#ffffff'
  ctx.strokeStyle = '#e2e8f0'
  ctx.lineWidth = 2
  drawRoundedRect(ctx, 48, 252, W - 96, 260, 24)
  ctx.fill()
  ctx.stroke()

  const purchaseVal = bsPurchase ? `${bsPurchase} (${input.purchaseDate})` : input.purchaseDate
  const amountVal =
    !isClaim && opts.hidePriceInResale
      ? 'Hidden by seller'
      : `${input.currency || 'NPR'} ${Math.round(input.totalAmount || 0).toLocaleString()}`
  const warrantyVal =
    input.warrantyMonths <= 0
      ? 'None recorded'
      : daysLeft >= 0
        ? `Active · ${daysLeft}d left (${bsExpiry || input.warrantyExpiresAt})`
        : `Expired (${bsExpiry || input.warrantyExpiresAt})`
  const serialVal = isClaim
    ? input.serialNumber || 'Not recorded'
    : maskSerial(input.serialNumber)
  const sellerOrPanLabel = isClaim ? 'SELLER PAN / VAT' : 'SELLER / STORE'
  const sellerOrPanVal = isClaim
    ? input.sellerPanVat || 'Not recorded'
    : opts.hideSellerInResale
      ? 'Redacted'
      : input.merchantName
  const extraLabel = isClaim ? 'SERVICE CONTACT / INVOICE' : 'PRIVACY PROTECTION'
  const extraVal = isClaim
    ? [opts.servicePhone?.trim(), input.invoiceNumber ? `Inv: ${input.invoiceNumber}` : '']
        .filter(Boolean)
        .join(' · ') || 'See original bill below'
    : `Top ${opts.redactTopPct}% & Bottom ${opts.redactBottomPct}% masked`

  const cells: Array<[string, string]> = [
    ['PURCHASE DATE (BS / AD)', purchaseVal],
    ['ORIGINAL BILL AMOUNT', amountVal],
    ['WARRANTY STATUS', warrantyVal],
    ['SERIAL NUMBER', serialVal],
    [sellerOrPanLabel, sellerOrPanVal],
    [extraLabel, extraVal],
  ]

  cells.forEach(([label, value], idx) => {
    const col = idx % 2
    const row = Math.floor(idx / 2)
    const cx = 80 + col * 476
    const cy = 294 + row * 78
    ctx.fillStyle = '#64748b'
    ctx.font = 'bold 17px system-ui, -apple-system, sans-serif'
    ctx.fillText(label, cx, cy)
    ctx.fillStyle =
      label === 'WARRANTY STATUS' && input.warrantyMonths > 0
        ? daysLeft >= 0
          ? '#047857'
          : '#be123c'
        : '#0f172a'
    ctx.font = '600 24px system-ui, -apple-system, sans-serif'
    ctx.fillText(truncateText(ctx, value, 445), cx, cy + 32)
  })

  // Receipt Image Frame
  const frameX = 48
  const frameY = 540
  const frameW = W - 96
  const frameH = 795

  ctx.fillStyle = '#ffffff'
  ctx.strokeStyle = '#cbd5e1'
  ctx.lineWidth = 2
  drawRoundedRect(ctx, frameX, frameY, frameW, frameH, 24)
  ctx.fill()
  ctx.stroke()

  const innerPad = 24
  const boxX = frameX + innerPad
  const boxY = frameY + innerPad
  const boxW = frameW - innerPad * 2
  const boxH = frameH - innerPad * 2

  let drewImage = false
  if (receiptBlob && receiptBlob.type.startsWith('image/')) {
    try {
      const img = await loadImageFromBlob(receiptBlob)
      const scale = Math.min(boxW / img.width, boxH / img.height)
      const drawW = img.width * scale
      const drawH = img.height * scale
      const drawX = boxX + (boxW - drawW) / 2
      const drawY = boxY + (boxH - drawH) / 2

      ctx.save()
      drawRoundedRect(ctx, boxX, boxY, boxW, boxH, 14)
      ctx.clip()
      ctx.drawImage(img, drawX, drawY, drawW, drawH)

      if (!isClaim) {
        if (opts.redactTopPct > 0) {
          const rh = (drawH * Math.min(60, Math.max(0, opts.redactTopPct))) / 100
          ctx.fillStyle = '#0f172a'
          ctx.fillRect(drawX, drawY, drawW, rh)
          ctx.fillStyle = '#e2e8f0'
          ctx.font = 'bold 22px system-ui, -apple-system, sans-serif'
          ctx.textAlign = 'center'
          ctx.fillText('PERSONAL DETAILS REDACTED', drawX + drawW / 2, drawY + Math.max(28, rh / 2 + 8))
          ctx.textAlign = 'left'
        }
        if (opts.redactBottomPct > 0) {
          const bh = (drawH * Math.min(50, Math.max(0, opts.redactBottomPct))) / 100
          ctx.fillStyle = '#0f172a'
          ctx.fillRect(drawX, drawY + drawH - bh, drawW, bh)
          ctx.fillStyle = '#e2e8f0'
          ctx.font = 'bold 20px system-ui, -apple-system, sans-serif'
          ctx.textAlign = 'center'
          ctx.fillText('FOOTER REDACTED', drawX + drawW / 2, drawY + drawH - bh / 2 + 7)
          ctx.textAlign = 'left'
        }
      }
      ctx.restore()
      drewImage = true
    } catch {
      drewImage = false
    }
  }

  if (!drewImage) {
    ctx.fillStyle = '#f1f5f9'
    drawRoundedRect(ctx, boxX, boxY, boxW, boxH, 16)
    ctx.fill()
    ctx.fillStyle = '#475569'
    ctx.font = 'bold 28px system-ui, -apple-system, sans-serif'
    ctx.textAlign = 'center'
    const isPdf = Boolean(
      receiptBlob?.type === 'application/pdf' || input.filePath?.toLowerCase().endsWith('.pdf')
    )
    ctx.fillText(
      isPdf ? 'Original PDF Receipt Stored in Vault' : 'No Receipt Image Attached',
      W / 2,
      frameY + frameH / 2 - 12
    )
    ctx.fillStyle = '#64748b'
    ctx.font = '22px system-ui, -apple-system, sans-serif'
    ctx.fillText(
      isPdf
        ? 'Open the original PDF inside ReceiptVault to attach alongside this card.'
        : 'Attach a receipt photo from your dashboard to include bill proof here.',
      W / 2,
      frameY + frameH / 2 + 28
    )
    ctx.textAlign = 'left'
  }

  // Footer
  const todayIso = new Date().toISOString().slice(0, 10)
  const todayBs = formatBsShort(todayIso)
  ctx.fillStyle = '#64748b'
  ctx.font = '20px system-ui, -apple-system, sans-serif'
  ctx.fillText('ReceiptVault • Nepal Proof-Backed Ledger', 48, H - 46)
  ctx.textAlign = 'right'
  ctx.fillText(
    `Generated ${todayBs ? `${todayBs} (${todayIso})` : todayIso}`,
    W - 48,
    H - 46
  )
  ctx.textAlign = 'left'

  const dataUrl = canvas.toDataURL('image/png')
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('PNG export failed'))), 'image/png')
  })
  return { dataUrl, blob }
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onloadend = () => {
      const res = typeof reader.result === 'string' ? reader.result : ''
      resolve(res.includes(',') ? res.split(',')[1] : res)
    }
    reader.onerror = reject
    reader.readAsDataURL(blob)
  })
}

export async function exportProofPng(blob: Blob, filename: string): Promise<string> {
  const cap = (
    window as unknown as {
      Capacitor?: {
        isNativePlatform?: () => boolean
        getPlatform?: () => string
        Plugins?: {
          ReceiptVaultExport?: {
            saveAndShareFile?: (opts: {
              filename: string
              base64Data: string
              mimeType: string
              shareSheet?: boolean
            }) => Promise<{ savedLocation?: string }>
          }
        }
      }
    }
  ).Capacitor

  if (
    cap?.isNativePlatform?.() &&
    cap?.getPlatform?.() === 'android' &&
    cap?.Plugins?.ReceiptVaultExport?.saveAndShareFile
  ) {
    const base64Data = await blobToBase64(blob)
    const res = await cap.Plugins.ReceiptVaultExport.saveAndShareFile({
      filename,
      base64Data,
      mimeType: 'image/png',
      shareSheet: true,
    })
    return res?.savedLocation ? `Saved to ${res.savedLocation}` : `Saved ${filename} to Downloads`
  }

  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1500)
  return `Downloaded ${filename}`
}
