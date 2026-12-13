export interface BsDate {
  year: number
  month: number // 1 = Baisakh .. 12 = Chaitra
  day: number
  monthName: string
  iso: string // YYYY-MM-DD (BS)
}

export const NEPALI_MONTH_NAMES = [
  'Baisakh',
  'Jestha',
  'Ashadh',
  'Shrawan',
  'Bhadra',
  'Ashwin',
  'Kartik',
  'Mangsir',
  'Poush',
  'Magh',
  'Falgun',
  'Chaitra',
] as const

// Nepal Fiscal Year order: Shrawan (4) through Ashadh (3)
export const FISCAL_MONTH_OPTIONS: ReadonlyArray<{ month: number; label: string }> = [
  { month: 4, label: 'Shrawan (04)' },
  { month: 5, label: 'Bhadra (05)' },
  { month: 6, label: 'Ashwin (06)' },
  { month: 7, label: 'Kartik (07)' },
  { month: 8, label: 'Mangsir (08)' },
  { month: 9, label: 'Poush (09)' },
  { month: 10, label: 'Magh (10)' },
  { month: 11, label: 'Falgun (11)' },
  { month: 12, label: 'Chaitra (12)' },
  { month: 1, label: 'Baisakh (01)' },
  { month: 2, label: 'Jestha (02)' },
  { month: 3, label: 'Ashadh (03)' },
]

// Verified BS month day counts starting from Baisakh 1, 2080 BS = 2023-04-14 AD
const BS_START_YEAR = 2080
const BS_ANCHOR_UTC_DAY = Math.floor(Date.UTC(2023, 3, 14) / 86400000)

const BS_MONTH_DAYS: ReadonlyArray<readonly number[]> = [
  // 2080 BS (2023-04-14 to 2024-04-12, 365d)
  [31, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 30],
  // 2081 BS (2024-04-13 to 2025-04-13, 366d)
  [31, 32, 31, 32, 31, 30, 30, 30, 29, 30, 29, 31],
  // 2082 BS (2025-04-14 to 2026-04-13, 365d)
  [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30],
  // 2083 BS (2026-04-14 to 2027-04-13, 365d)
  [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30],
  // 2084 BS (2027-04-14 to 2028-04-12, 365d)
  [31, 31, 32, 31, 31, 30, 30, 30, 29, 30, 30, 30],
]

export function adToBs(isoDate?: string | null): BsDate | null {
  if (!isoDate) return null
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate.trim())
  if (!match) return null

  const adYear = Number(match[1])
  const adMonth = Number(match[2])
  const adDay = Number(match[3])
  if (adMonth < 1 || adMonth > 12 || adDay < 1 || adDay > 31) return null

  const targetUtcDay = Math.floor(Date.UTC(adYear, adMonth - 1, adDay) / 86400000)
  let remaining = targetUtcDay - BS_ANCHOR_UTC_DAY
  if (remaining < 0) return null

  for (let yIdx = 0; yIdx < BS_MONTH_DAYS.length; yIdx++) {
    const months = BS_MONTH_DAYS[yIdx]
    for (let mIdx = 0; mIdx < 12; mIdx++) {
      const daysInMonth = months[mIdx]
      if (remaining < daysInMonth) {
        const year = BS_START_YEAR + yIdx
        const month = mIdx + 1
        const day = remaining + 1
        const mm = String(month).padStart(2, '0')
        const dd = String(day).padStart(2, '0')
        return {
          year,
          month,
          day,
          monthName: NEPALI_MONTH_NAMES[mIdx],
          iso: `${year}-${mm}-${dd}`,
        }
      }
      remaining -= daysInMonth
    }
  }

  return null
}

export function formatBsIso(isoDate?: string | null): string {
  return adToBs(isoDate)?.iso || ''
}

export function formatBsShort(isoDate?: string | null): string {
  const bs = adToBs(isoDate)
  if (!bs) return ''
  return `${bs.day} ${bs.monthName} ${bs.year}`
}

export function getBsMonthNumber(isoDate?: string | null): number | null {
  return adToBs(isoDate)?.month ?? null
}
