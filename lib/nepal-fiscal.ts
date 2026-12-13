export type PeriodFilter =
  | 'all'
  | 'this_month'
  | 'last_30_days'
  | 'fy_2083_84'
  | 'fy_2082_83'
  | 'fy_2081_82'
  | 'ad_2026'
  | 'ad_2025'

export interface PeriodRangeConfig {
  label: string
  shortLabel: string
  hint?: string
  start?: string
  end?: string
}

export const PERIOD_RANGES: Record<PeriodFilter, PeriodRangeConfig> = {
  all: { label: 'All Time', shortLabel: 'All Time' },
  this_month: { label: 'This Month', shortLabel: 'This Month', hint: 'Current calendar month' },
  last_30_days: { label: 'Last 30 Days', shortLabel: '30 Days', hint: 'Rolling 30-day window' },
  fy_2083_84: {
    label: 'Nepali FY 2083/84 (Shrawan-Ashadh)',
    shortLabel: 'FY 2083/84',
    hint: '2026-07-17 to 2027-07-16',
    start: '2026-07-17',
    end: '2027-07-16',
  },
  fy_2082_83: {
    label: 'Nepali FY 2082/83 (Shrawan-Ashadh)',
    shortLabel: 'FY 2082/83',
    hint: '2025-07-17 to 2026-07-16',
    start: '2025-07-17',
    end: '2026-07-16',
  },
  fy_2081_82: {
    label: 'Nepali FY 2081/82 (Shrawan-Ashadh)',
    shortLabel: 'FY 2081/82',
    hint: '2024-07-16 to 2025-07-16',
    start: '2024-07-16',
    end: '2025-07-16',
  },
  ad_2026: {
    label: 'Year 2026 (AD)',
    shortLabel: '2026 AD',
    start: '2026-01-01',
    end: '2026-12-31',
  },
  ad_2025: {
    label: 'Year 2025 (AD)',
    shortLabel: '2025 AD',
    start: '2025-01-01',
    end: '2025-12-31',
  },
}

function toIsoDate(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function getPeriodRange(period: PeriodFilter): PeriodRangeConfig {
  const base = PERIOD_RANGES[period]
  const now = new Date()

  if (period === 'this_month') {
    const start = new Date(now.getFullYear(), now.getMonth(), 1)
    const end = new Date(now.getFullYear(), now.getMonth() + 1, 0)
    return { ...base, start: toIsoDate(start), end: toIsoDate(end) }
  }

  if (period === 'last_30_days') {
    const start = new Date(now)
    start.setDate(start.getDate() - 29)
    return { ...base, start: toIsoDate(start), end: toIsoDate(now) }
  }

  return base
}
