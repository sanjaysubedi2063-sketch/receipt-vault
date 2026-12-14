import { type ExpenseCategory, type PaymentMethod, type VaultSpace } from '@/lib/expense-config'

export interface RawCapturedAlert {
  id: string
  packageName: string
  appLabel: string
  title: string
  text: string
  postedAt: number
}

export interface ParsedNepalAlert {
  id: string
  sourceLabel: string
  merchantName: string
  amount: number
  currency: string
  purchaseDate: string
  paymentMethod: PaymentMethod
  category: ExpenseCategory
  vaultSpace: VaultSpace
  rawSnippet: string
  postedAt: number
}

const IGNORE_RE = /\b(otp|one\s*time\s*password|verification\s*code|login\s*code|mpin|credited|credit\s*alert|received\s+from|has\s+sent\s+you|deposited|cashback|promo|offer)\b/i
const AMT_PRE_RE = /\b(npr|nrs\.?|rs\.?|usd|inr)\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)/i
const AMT_SUF_RE = /([0-9][0-9,]*(?:\.[0-9]{1,2})?)\s*(npr|nrs\.?|rs\.?|usd|inr)\b/i
const GENERIC_TITLES = new Set(['esewa','khalti','fonepay','ime pay','connectips','messages','messaging','sms','transaction alert','debit alert','payment alert','payment successful','alert'])

const mask = (s: string) => (s || '').replace(/\b\d{10,19}\b/g, 'XXXX').replace(/\s+/g, ' ').trim()

function toIsoDate(ms: number): string {
  const d = new Date(ms > 0 ? ms : Date.now())
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function normCurrency(raw: string): string {
  const c = (raw || '').replace(/\./g, '').toUpperCase()
  return c === 'USD' || c === 'INR' ? c : 'NPR'
}

function detectMethod(pkg: string, title: string, text: string): { method: PaymentMethod; sourceLabel: string } {
  const h = `${pkg} ${title} ${text}`.toLowerCase()
  if (h.includes('esewa')) return { method: 'esewa', sourceLabel: 'eSewa' }
  if (h.includes('khalti')) return { method: 'khalti', sourceLabel: 'Khalti' }
  if (h.includes('fonepay') || h.includes('qr pay') || h.includes('qr payment')) return { method: 'fonepay', sourceLabel: 'Fonepay' }
  if (/\b(pos|atm|visa|mastercard|debit\s*card|credit\s*card|card\s*ending)\b/i.test(h)) return { method: 'card', sourceLabel: 'Card' }
  if (/\b(connectips|ime\s*pay|imepay|nabil|nic\s*asia|nicasia|global\s*ime|siddhartha|sanima|himalayan|prabhu|kumari|laxmi|machhapuchchhre|everest|citizens|nmb|rbb|adbl|nepal\s*bank|sbi|scb|bank|a\/c|acct|account)\b/i.test(h)) {
    return { method: 'bank_transfer', sourceLabel: 'Bank Alert' }
  }
  return { method: 'other', sourceLabel: 'Wallet / SMS' }
}

function inferCategory(merchant: string, combined: string): ExpenseCategory {
  const h = `${merchant} ${combined}`.toLowerCase()
  if (/\b(nea|electricity|worldlink|vianet|subisu|classic\s*tech|cgnet|dishhome|khanepani|ntc|ncell|smartcell|topup|recharge|internet|wifi|water\s*bill)\b/.test(h)) return 'utilities_internet'
  if (/\b(foodmandu|bhoj|cafe|coffee|bakery|restaurant|momo|thakali|pizza|burger|bistro|kitchen|sekuwa|tea|chiya|bar|grill|dining)\b/.test(h)) return 'food_dining'
  if (/\b(bhatbhateni|bbsm|bigmart|salesberry|mart|grocery|supermarket|kirana|dairy|fruits|vegetable)\b/.test(h)) return 'groceries'
  if (/\b(pathao|indrive|tootle|taxi|petrol|diesel|fuel|oil\s*store|noc|parking|bus|airlines|buddha\s*air|yeti\s*air|shree\s*air)\b/.test(h)) return 'transport_fuel'
  if (/\b(pharmacy|hospital|clinic|medical|lab|diagnostic|dental|doctor|medicine|health)\b/.test(h)) return 'health_medical'
  if (/\b(netflix|spotify|chatgpt|openai|claude|icloud|apple\.com|google\s*one|youtube|adobe|canva|github|vercel|aws|domain|hosting)\b/.test(h)) return 'software_subscriptions'
  if (/\b(daraz|sastodeal|hamrobazar|miniso|clothing|shoes|fashion|store|mall|shop)\b/.test(h)) return 'shopping_personal'
  if (/\b(rent|house\s*rent|room\s*rent|flat\s*rent|hostel)\b/.test(h)) return 'rent_housing'
  if (/\b(school|college|tuition|exam|course|udemy|coursera|books|stationery)\b/.test(h)) return 'education'
  if (/\b(hotel|resort|lodge|booking|airbnb|homestay)\b/.test(h)) return 'travel_lodging'
  return 'other'
}

function cleanMerchant(raw: string): string {
  const out = raw
    .replace(/\b(?:on|at|via|from|using|with|ref\.?|txn\.?|txnid|id|remarks?|a\/c|ac|account|bal|balance)\b[\s\S]*$/i, '')
    .replace(/[\(\[\{].*?[\)\]\}]/g, '')
    .replace(/[^a-zA-Z0-9\s&'.,/-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^[-:.,/\s]+|[-:.,/\s]+$/g, '')
  return out.length > 52 ? out.slice(0, 52).trim() : out
}

function extractMerchant(title: string, text: string, fallback: string): string {
  const patterns = [
    /(?:paid\s+to|payment\s+to|sent\s+to|transferred\s+to|merchant\s*[:\-]\s*|towards\s+|bill\s+payment\s+(?:for|to)\s+)([a-zA-Z0-9][a-zA-Z0-9\s&'.,/-]{1,55})/i,
    /(?:\bat\s+|\bto\s+)([a-zA-Z][a-zA-Z0-9\s&'.,/-]{1,48})/i,
  ]
  for (const re of patterns) {
    const m = re.exec(text)
    if (m?.[1]) {
      const c = cleanMerchant(m[1])
      if (c.length >= 2 && !/^(your|my|the|npr|rs|nrs|account|wallet|bank|mobile)$/i.test(c)) return c
    }
  }
  const ct = cleanMerchant(title)
  return ct.length >= 2 && !GENERIC_TITLES.has(ct.toLowerCase()) ? ct : `${fallback} Payment`
}

export function parseNepalAlert(alert: RawCapturedAlert, defaultSpace: VaultSpace = 'personal'): ParsedNepalAlert | null {
  const title = mask(alert.title || '')
  const text = mask(alert.text || '')
  const combined = `${title} ${text}`.trim()
  if (!combined || IGNORE_RE.test(combined)) return null

  let amount = 0
  let currency = 'NPR'
  const pre = AMT_PRE_RE.exec(combined)
  if (pre) {
    currency = normCurrency(pre[1])
    amount = Number(pre[2].replace(/,/g, ''))
  } else {
    const suf = AMT_SUF_RE.exec(combined)
    if (suf) {
      amount = Number(suf[1].replace(/,/g, ''))
      currency = normCurrency(suf[2])
    }
  }
  if (!Number.isFinite(amount) || amount <= 0) return null

  const { method, sourceLabel } = detectMethod(alert.packageName || '', title, text)
  const merchantName = extractMerchant(title, text, sourceLabel)
  return {
    id: alert.id,
    sourceLabel: alert.appLabel && !/messaging|mms|sms/i.test(alert.appLabel) ? alert.appLabel : sourceLabel,
    merchantName,
    amount: Number(amount.toFixed(2)),
    currency,
    purchaseDate: toIsoDate(alert.postedAt),
    paymentMethod: method,
    category: inferCategory(merchantName, combined),
    vaultSpace: defaultSpace,
    rawSnippet: (text || title).slice(0, 180),
    postedAt: alert.postedAt || Date.now(),
  }
}
