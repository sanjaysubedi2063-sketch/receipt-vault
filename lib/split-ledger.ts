import { formatBsShort } from '@/lib/bikram-sambat'

export interface SplitParticipant {
  id: string
  name: string
  amount: number
  settledAt: string | null
}

export interface ReceiptSplitData {
  participants: SplitParticipant[]
}

const SPLIT_MARKER_RE = /\n?\[RV_SPLIT:(\{[\s\S]*?\})\]\s*$/

export function parseReceiptSplit(rawNotes?: string | null): {
  cleanNotes: string
  split: ReceiptSplitData | null
} {
  const text = rawNotes || ''
  const match = SPLIT_MARKER_RE.exec(text)
  if (!match) {
    return { cleanNotes: text.trim(), split: null }
  }
  const cleanNotes = text.slice(0, match.index).trim()
  try {
    const parsed = JSON.parse(match[1]) as { participants?: unknown }
    if (!Array.isArray(parsed?.participants)) {
      return { cleanNotes, split: null }
    }
    const participants: SplitParticipant[] = parsed.participants
      .map((p, idx) => {
        const obj = p as Record<string, unknown>
        const name = typeof obj?.name === 'string' ? obj.name.trim() : ''
        const amount = Math.max(0, Number(obj?.amount) || 0)
        const settledAt =
          typeof obj?.settledAt === 'string' && obj.settledAt.trim()
            ? obj.settledAt.trim()
            : null
        const id =
          typeof obj?.id === 'string' && obj.id.trim() ? obj.id.trim() : `p_${idx + 1}`
        return { id, name, amount: Number(amount.toFixed(2)), settledAt }
      })
      .filter((p) => p.name.length > 0 && p.amount > 0)

    if (participants.length === 0) {
      return { cleanNotes, split: null }
    }
    return { cleanNotes, split: { participants } }
  } catch {
    return { cleanNotes, split: null }
  }
}

export function stripSplitMeta(rawNotes?: string | null): string {
  return parseReceiptSplit(rawNotes).cleanNotes
}

export function serializeReceiptSplit(
  cleanNotes: string,
  split: ReceiptSplitData | null
): string | null {
  const base = cleanNotes.trim()
  if (!split || split.participants.length === 0) {
    return base || null
  }
  const compact: ReceiptSplitData = {
    participants: split.participants
      .filter((p) => p.name.trim() && p.amount > 0)
      .map((p) => ({
        id: p.id,
        name: p.name.trim(),
        amount: Number(Math.max(0, p.amount).toFixed(2)),
        settledAt: p.settledAt || null,
      })),
  }
  if (compact.participants.length === 0) {
    return base || null
  }
  const marker = `[RV_SPLIT:${JSON.stringify(compact)}]`
  return base ? `${base}\n${marker}` : marker
}

export function preserveSplitMeta(
  editedCleanNotes: string,
  existingRawNotes?: string | null
): string | null {
  const { split } = parseReceiptSplit(existingRawNotes)
  return serializeReceiptSplit(editedCleanNotes, split)
}

export interface SplitMetrics {
  hasSplit: boolean
  yourShare: number
  othersTotal: number
  pendingTotal: number
  settledTotal: number
  pendingCount: number
  totalParticipants: number
  participants: SplitParticipant[]
}

export function getSplitMetrics(
  totalAmount: number,
  rawNotes?: string | null
): SplitMetrics {
  const total = Math.max(0, Number(totalAmount) || 0)
  const { split } = parseReceiptSplit(rawNotes)
  if (!split || split.participants.length === 0) {
    return {
      hasSplit: false,
      yourShare: total,
      othersTotal: 0,
      pendingTotal: 0,
      settledTotal: 0,
      pendingCount: 0,
      totalParticipants: 0,
      participants: [],
    }
  }
  const othersTotal = split.participants.reduce((s, p) => s + p.amount, 0)
  const pendingTotal = split.participants
    .filter((p) => !p.settledAt)
    .reduce((s, p) => s + p.amount, 0)
  const settledTotal = Math.max(0, othersTotal - pendingTotal)
  const yourShare = Math.max(0, Number((total - othersTotal).toFixed(2)))
  return {
    hasSplit: true,
    yourShare,
    othersTotal: Number(othersTotal.toFixed(2)),
    pendingTotal: Number(pendingTotal.toFixed(2)),
    settledTotal: Number(settledTotal.toFixed(2)),
    pendingCount: split.participants.filter((p) => !p.settledAt).length,
    totalParticipants: split.participants.length,
    participants: split.participants,
  }
}

export function getNetExpenseAmount(
  totalAmount: number,
  rawNotes?: string | null
): number {
  return getSplitMetrics(totalAmount, rawNotes).yourShare
}

export interface UdharoInputReceipt {
  receiptId: string
  title: string
  merchantName: string
  purchaseDate: string
  totalAmount: number
  currency: string
  notes?: string | null
}

export interface UdharoEntry {
  key: string
  receiptId: string
  participantId: string
  personName: string
  title: string
  merchantName: string
  purchaseDate: string
  currency: string
  amount: number
  settledAt: string | null
}

export interface UdharoSummary {
  pendingEntries: UdharoEntry[]
  settledEntries: UdharoEntry[]
  pendingTotals: Array<{ currency: string; amount: number }>
  personTotals: Array<{ name: string; currency: string; amount: number; count: number }>
}

export function summarizeUdharoLedger(receipts: UdharoInputReceipt[]): UdharoSummary {
  const seen = new Set<string>()
  const pendingEntries: UdharoEntry[] = []
  const settledEntries: UdharoEntry[] = []
  const currMap = new Map<string, number>()
  const personMap = new Map<string, { name: string; currency: string; amount: number; count: number }>()

  for (const r of receipts) {
    if (!r.receiptId || seen.has(r.receiptId)) continue
    seen.add(r.receiptId)
    const { split } = parseReceiptSplit(r.notes)
    if (!split) continue
    const curr = (r.currency || 'NPR').toUpperCase()

    for (const p of split.participants) {
      const entry: UdharoEntry = {
        key: `${r.receiptId}__${p.id}`,
        receiptId: r.receiptId,
        participantId: p.id,
        personName: p.name,
        title: r.title || r.merchantName,
        merchantName: r.merchantName,
        purchaseDate: r.purchaseDate,
        currency: curr,
        amount: p.amount,
        settledAt: p.settledAt,
      }
      if (p.settledAt) {
        settledEntries.push(entry)
      } else {
        pendingEntries.push(entry)
        currMap.set(curr, (currMap.get(curr) || 0) + p.amount)
        const pKey = `${p.name.toLowerCase()}__${curr}`
        const prev = personMap.get(pKey)
        if (prev) {
          prev.amount = Number((prev.amount + p.amount).toFixed(2))
          prev.count += 1
        } else {
          personMap.set(pKey, {
            name: p.name,
            currency: curr,
            amount: p.amount,
            count: 1,
          })
        }
      }
    }
  }

  pendingEntries.sort((a, b) => b.purchaseDate.localeCompare(a.purchaseDate))
  settledEntries.sort((a, b) => (b.settledAt || '').localeCompare(a.settledAt || ''))

  return {
    pendingEntries,
    settledEntries,
    pendingTotals: Array.from(currMap.entries()).map(([currency, amount]) => ({
      currency,
      amount: Number(amount.toFixed(2)),
    })),
    personTotals: Array.from(personMap.values()).sort((a, b) => b.amount - a.amount),
  }
}

export function buildUdharoNudgeText(opts: {
  personName: string
  amount: number
  currency: string
  title: string
  purchaseDate: string
}): string {
  const bsDate = formatBsShort(opts.purchaseDate)
  const dateStr = bsDate ? `${bsDate} (${opts.purchaseDate})` : opts.purchaseDate
  const amtStr = `${opts.currency || 'NPR'} ${Math.round(opts.amount).toLocaleString()}`
  return `Hi ${opts.personName}, quick reminder for ${opts.title} (${dateStr}) — your share is ${amtStr}. You can send it via eSewa/Khalti/Fonepay whenever convenient. Thanks!`
}
