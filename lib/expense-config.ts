export type VaultSpace = 'personal' | 'business'
export type SpaceFilter = 'all' | VaultSpace

export type PaymentMethod =
  | 'cash'
  | 'esewa'
  | 'khalti'
  | 'fonepay'
  | 'bank_transfer'
  | 'card'
  | 'other'

export type BillType =
  | 'vat_invoice'
  | 'pan_bill'
  | 'general_receipt'
  | 'no_bill'

export type ExpenseCategory =
  | 'food_dining'
  | 'groceries'
  | 'transport_fuel'
  | 'utilities_internet'
  | 'rent_housing'
  | 'electronics_gear'
  | 'office_supplies'
  | 'software_subscriptions'
  | 'health_medical'
  | 'education'
  | 'travel_lodging'
  | 'shopping_personal'
  | 'services_professional'
  | 'other'

export interface ExpenseOption<T extends string> {
  value: T
  label: string
  badgeClass: string
}

export const EXPENSE_CATEGORIES: ExpenseOption<ExpenseCategory>[] = [
  { value: 'food_dining', label: 'Food & Dining', badgeClass: 'bg-orange-100 text-orange-800 dark:bg-orange-950/60 dark:text-orange-300' },
  { value: 'groceries', label: 'Groceries', badgeClass: 'bg-lime-100 text-lime-800 dark:bg-lime-950/60 dark:text-lime-300' },
  { value: 'transport_fuel', label: 'Transport & Fuel', badgeClass: 'bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300' },
  { value: 'utilities_internet', label: 'Utilities & Internet', badgeClass: 'bg-cyan-100 text-cyan-800 dark:bg-cyan-950/60 dark:text-cyan-300' },
  { value: 'rent_housing', label: 'Rent & Housing', badgeClass: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300' },
  { value: 'electronics_gear', label: 'Electronics & Gear', badgeClass: 'bg-violet-100 text-violet-800 dark:bg-violet-950/60 dark:text-violet-300' },
  { value: 'office_supplies', label: 'Office & Supplies', badgeClass: 'bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300' },
  { value: 'software_subscriptions', label: 'Software & Cloud', badgeClass: 'bg-purple-100 text-purple-800 dark:bg-purple-950/60 dark:text-purple-300' },
  { value: 'health_medical', label: 'Health & Medical', badgeClass: 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300' },
  { value: 'education', label: 'Education', badgeClass: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300' },
  { value: 'travel_lodging', label: 'Travel & Lodging', badgeClass: 'bg-teal-100 text-teal-800 dark:bg-teal-950/60 dark:text-teal-300' },
  { value: 'shopping_personal', label: 'Shopping', badgeClass: 'bg-pink-100 text-pink-800 dark:bg-pink-950/60 dark:text-pink-300' },
  { value: 'services_professional', label: 'Professional Services', badgeClass: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300' },
  { value: 'other', label: 'Other / General', badgeClass: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300' },
]

export const PAYMENT_METHODS: ExpenseOption<PaymentMethod>[] = [
  { value: 'cash', label: 'Cash', badgeClass: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300' },
  { value: 'esewa', label: 'eSewa', badgeClass: 'bg-green-100 text-green-800 dark:bg-green-950/60 dark:text-green-300' },
  { value: 'khalti', label: 'Khalti', badgeClass: 'bg-purple-100 text-purple-800 dark:bg-purple-950/60 dark:text-purple-300' },
  { value: 'fonepay', label: 'Fonepay', badgeClass: 'bg-red-100 text-red-800 dark:bg-red-950/60 dark:text-red-300' },
  { value: 'bank_transfer', label: 'Bank Transfer', badgeClass: 'bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300' },
  { value: 'card', label: 'Card', badgeClass: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300' },
  { value: 'other', label: 'Other', badgeClass: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300' },
]

export const BILL_TYPES: ExpenseOption<BillType>[] = [
  { value: 'vat_invoice', label: 'VAT Invoice', badgeClass: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300' },
  { value: 'pan_bill', label: 'PAN Bill', badgeClass: 'bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300' },
  { value: 'general_receipt', label: 'Receipt', badgeClass: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300' },
  { value: 'no_bill', label: 'No Bill', badgeClass: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300' },
]

export const EXPENSE_CATEGORY_VALUES = EXPENSE_CATEGORIES.map((c) => c.value)
export const PAYMENT_METHOD_VALUES = PAYMENT_METHODS.map((m) => m.value)
export const BILL_TYPE_VALUES = BILL_TYPES.map((b) => b.value)

export function normalizeCategory(raw?: string | null): ExpenseCategory {
  const v = (raw || '').trim().toLowerCase()
  if (!v || v === 'general' || v === 'other') return 'other'
  const direct = EXPENSE_CATEGORIES.find((c) => c.value === v || c.label.toLowerCase() === v)
  if (direct) return direct.value
  if (v.includes('food') || v.includes('dining') || v.includes('cafe') || v.includes('restaurant')) return 'food_dining'
  if (v.includes('grocer') || v.includes('mart') || v.includes('supermarket')) return 'groceries'
  if (v.includes('transport') || v.includes('fuel') || v.includes('petrol') || v.includes('ride') || v.includes('pathao')) return 'transport_fuel'
  if (v.includes('utilit') || v.includes('internet') || v.includes('electric') || v.includes('water') || v.includes('telecom')) return 'utilities_internet'
  if (v.includes('rent') || v.includes('hous')) return 'rent_housing'
  if (v.includes('electron') || v.includes('tech') || v.includes('hardware') || v.includes('gadget') || v.includes('appliance')) return 'electronics_gear'
  if (v.includes('office') || v.includes('stationer') || v.includes('suppl')) return 'office_supplies'
  if (v.includes('software') || v.includes('saas') || v.includes('subscri') || v.includes('cloud')) return 'software_subscriptions'
  if (v.includes('health') || v.includes('medic') || v.includes('pharma') || v.includes('clinic') || v.includes('hospital')) return 'health_medical'
  if (v.includes('educat') || v.includes('book') || v.includes('course') || v.includes('tuition')) return 'education'
  if (v.includes('travel') || v.includes('hotel') || v.includes('flight') || v.includes('lodg')) return 'travel_lodging'
  if (v.includes('shop') || v.includes('cloth') || v.includes('fashion')) return 'shopping_personal'
  if (v.includes('service') || v.includes('consult') || v.includes('legal') || v.includes('audit') || v.includes('repair')) return 'services_professional'
  return 'other'
}

export function normalizePaymentMethod(raw?: string | null): PaymentMethod {
  const v = (raw || '').trim().toLowerCase()
  const direct = PAYMENT_METHODS.find((m) => m.value === v || m.label.toLowerCase() === v)
  if (direct) return direct.value
  if (v.includes('esewa')) return 'esewa'
  if (v.includes('khalti')) return 'khalti'
  if (v.includes('fonepay') || v.includes('qr')) return 'fonepay'
  if (v.includes('bank') || v.includes('connectips') || v.includes('transfer') || v.includes('cheque')) return 'bank_transfer'
  if (v.includes('card') || v.includes('visa') || v.includes('master') || v.includes('pos')) return 'card'
  if (v.includes('cash')) return 'cash'
  return 'cash'
}

export function getCategoryMeta(raw?: string | null): ExpenseOption<ExpenseCategory> {
  const key = normalizeCategory(raw)
  return EXPENSE_CATEGORIES.find((c) => c.value === key) || EXPENSE_CATEGORIES[EXPENSE_CATEGORIES.length - 1]
}

export function getPaymentMethodMeta(raw?: string | null): ExpenseOption<PaymentMethod> {
  const key = normalizePaymentMethod(raw)
  return PAYMENT_METHODS.find((m) => m.value === key) || PAYMENT_METHODS[0]
}

export function getBillTypeMeta(raw?: string | null): ExpenseOption<BillType> {
  return BILL_TYPES.find((b) => b.value === raw) || BILL_TYPES[2]
}

export function hasValidPanVat(panVat?: string | null): boolean {
  const digits = (panVat || '').replace(/\D/g, '')
  return digits.length === 9
}

export function computeBillType(input: {
  filePath?: string | null
  sellerPanVat?: string | null
  vatAmount?: number | null
}): BillType {
  const hasPan = Boolean((input.sellerPanVat || '').trim())
  const hasVat = Number(input.vatAmount || 0) > 0
  const hasFile = Boolean((input.filePath || '').trim())
  if (hasVat && hasPan) return 'vat_invoice'
  if (hasPan) return 'pan_bill'
  if (!hasFile) return 'no_bill'
  return 'general_receipt'
}

export function computeIsVatClaimable(input: {
  vaultSpace?: VaultSpace | null
  sellerPanVat?: string | null
  vatAmount?: number | null
}): boolean {
  return (
    input.vaultSpace === 'business' &&
    Number(input.vatAmount || 0) > 0 &&
    hasValidPanVat(input.sellerPanVat)
  )
}
