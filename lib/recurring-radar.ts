export type BillingCadence = 'monthly' | 'quarterly' | 'half-yearly' | 'yearly'
export type RecurringStatus = 'overdue' | 'due-soon' | 'upcoming' | 'scheduled'

export interface RecurringInputReceipt {
  id: string
  merchant_name: string
  purchase_date: string
  total_amount: number
  currency: string
  category?: string | null
  vault_space?: string | null
}

export interface RecurringBillItem {
  key: string
  merchant: string
  category: string
  currency: string
  cadence: BillingCadence
  cadenceLabel: string
  avgIntervalDays: number
  billCount: number
  lastPaidDate: string
  nextDueDate: string
  daysUntilDue: number
  status: RecurringStatus
  latestAmount: number
  baselineAmount: number
  monthlyEquivalent: number
  driftPct: number
  isPriceCreep: boolean
}

export interface RecurringRadarSummary {
  bills: RecurringBillItem[]
  dueSoonCount: number
  overdueCount: number
  priceCreepCount: number
  monthlyTotals: Array<{ currency: string; amount: number }>
}

const ALIAS_RULES: Array<[RegExp, string]> = [
  [/\b(nea|nepal electricity|bijuli)\b/, 'nea electricity'],
  [/\b(kukl|khanepani)\b/, 'khanepani'],
  [/\bworld\s*link\b/, 'worldlink'],
  [/\bvianet\b/, 'vianet'],
  [/\bsubisu\b/, 'subisu'],
  [/\bclassic\s*tech\b/, 'classictech'],
  [/\bdish\s*home\b/, 'dishhome'],
  [/\b(ncell|axiata)\b/, 'ncell'],
  [/\b(ntc|nepal telecom|namaste)\b/, 'nepal telecom'],
]

function normalizeMerchantKey(name: string): string {
  const lower = name.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim()
  for (const [re, canonical] of ALIAS_RULES) {
    if (re.test(lower)) return canonical
  }
  return lower.replace(/\b(pvt|ltd|limited|inc|nepal|communications|counter|bill|payment)\b/g, '').replace(/\s+/g, ' ').trim() || lower
}

function parseUtcDay(iso: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso.trim())
  if (!m) return null
  return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
}

function toIsoDate(utcMs: number): string {
  const d = new Date(utcMs)
  const y = d.getUTCFullYear()
  const mo = String(d.getUTCMonth() + 1).padStart(2, '0')
  const day = String(d.getUTCDate()).padStart(2, '0')
  return `${y}-${mo}-${day}`
}

function classifyCadence(medianGap: number): { cadence: BillingCadence; label: string; nominalDays: number; months: number } | null {
  if (medianGap >= 22 && medianGap <= 40) return { cadence: 'monthly', label: 'Monthly', nominalDays: 30, months: 1 }
  if (medianGap >= 75 && medianGap <= 108) return { cadence: 'quarterly', label: 'Quarterly', nominalDays: 90, months: 3 }
  if (medianGap >= 160 && medianGap <= 205) return { cadence: 'half-yearly', label: 'Half-Yearly', nominalDays: 182, months: 6 }
  if (medianGap >= 335 && medianGap <= 395) return { cadence: 'yearly', label: 'Yearly', nominalDays: 365, months: 12 }
  return null
}

export function detectRecurringBills(receipts: RecurringInputReceipt[], todayIso?: string): RecurringRadarSummary {
  const now = new Date()
  const todayUtc = (todayIso && parseUtcDay(todayIso)) || Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())

  const seenIds = new Set<string>()
  const groups = new Map<string, Array<RecurringInputReceipt & { utc: number }>>()

  for (const r of receipts) {
    if (!r.id || seenIds.has(r.id) || !r.merchant_name?.trim() || !(r.total_amount > 0)) continue
    const utc = parseUtcDay(r.purchase_date)
    if (utc === null) continue
    seenIds.add(r.id)
    const key = `${normalizeMerchantKey(r.merchant_name)}__${(r.currency || 'NPR').toUpperCase()}`
    const arr = groups.get(key) || []
    arr.push({ ...r, utc })
    groups.set(key, arr)
  }

  const bills: RecurringBillItem[] = []
  const monthlyMap = new Map<string, number>()

  groups.forEach((rawList, key) => {
    rawList.sort((a, b) => a.utc - b.utc)
    const byDate: Array<RecurringInputReceipt & { utc: number }> = []
    for (const item of rawList) {
      const prev = byDate[byDate.length - 1]
      if (prev && prev.utc === item.utc) {
        prev.total_amount += item.total_amount
      } else {
        byDate.push({ ...item })
      }
    }
    if (byDate.length < 2) return

    const gaps: number[] = []
    for (let i = 1; i < byDate.length; i++) {
      gaps.push(Math.round((byDate[i].utc - byDate[i - 1].utc) / 86400000))
    }
    const sortedGaps = [...gaps].sort((a, b) => a - b)
    const medianGap = sortedGaps[Math.floor(sortedGaps.length / 2)]
    const match = classifyCadence(medianGap)
    if (!match) return

    const latest = byDate[byDate.length - 1]
    const nextDueUtc = latest.utc + match.nominalDays * 86400000
    const daysUntilDue = Math.round((nextDueUtc - todayUtc) / 86400000)
    if (daysUntilDue < -45) return

    const prior = byDate.slice(Math.max(0, byDate.length - 4), byDate.length - 1)
    const baselineAmount = prior.reduce((s, x) => s + x.total_amount, 0) / prior.length
    const driftPct = baselineAmount > 0 ? Math.round(((latest.total_amount - baselineAmount) / baselineAmount) * 100) : 0
    const curr = (latest.currency || 'NPR').toUpperCase()
    const minJump = curr === 'NPR' ? 50 : 1
    const isPriceCreep = driftPct >= 10 && latest.total_amount - baselineAmount >= minJump

    const status: RecurringStatus =
      daysUntilDue < 0 ? 'overdue' : daysUntilDue <= 10 ? 'due-soon' : daysUntilDue <= 35 ? 'upcoming' : 'scheduled'

    const monthlyEquivalent = Number((latest.total_amount / match.months).toFixed(2))
    monthlyMap.set(curr, (monthlyMap.get(curr) || 0) + monthlyEquivalent)

    bills.push({
      key,
      merchant: latest.merchant_name.trim(),
      category: latest.category || 'Utilities',
      currency: curr,
      cadence: match.cadence,
      cadenceLabel: match.label,
      avgIntervalDays: medianGap,
      billCount: byDate.length,
      lastPaidDate: latest.purchase_date.slice(0, 10),
      nextDueDate: toIsoDate(nextDueUtc),
      daysUntilDue,
      status,
      latestAmount: Number(latest.total_amount.toFixed(2)),
      baselineAmount: Number(baselineAmount.toFixed(2)),
      monthlyEquivalent,
      driftPct,
      isPriceCreep,
    })
  })

  bills.sort((a, b) => a.daysUntilDue - b.daysUntilDue)

  return {
    bills,
    dueSoonCount: bills.filter((b) => b.status === 'due-soon').length,
    overdueCount: bills.filter((b) => b.status === 'overdue').length,
    priceCreepCount: bills.filter((b) => b.isPriceCreep).length,
    monthlyTotals: Array.from(monthlyMap.entries()).map(([currency, amount]) => ({
      currency,
      amount: Number(amount.toFixed(2)),
    })),
  }
}
