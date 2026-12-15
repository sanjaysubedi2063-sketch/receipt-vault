'use client'

import { useEffect, useState } from 'react'
import {
  Briefcase,
  ChevronDown,
  ChevronUp,
  Loader2,
  ShieldCheck,
  User,
  X,
  Zap,
} from 'lucide-react'
import {
  EXPENSE_CATEGORIES,
  PAYMENT_METHODS,
  type ExpenseCategory,
  type PaymentMethod,
  type VaultSpace,
} from '@/lib/expense-config'

export interface QuickExpenseInput {
  vault_space: VaultSpace
  merchant_name: string
  item_name: string
  total_amount: number
  vat_amount: number
  currency: string
  purchase_date: string
  category: ExpenseCategory
  payment_method: PaymentMethod
  is_tax_deductible: boolean
  is_reimbursable: boolean
  seller_pan_vat: string
  invoice_number: string
  warranty_months: number
  return_window_days: number
  serial_number: string
  notes: string
}

interface QuickExpenseModalProps {
  open: boolean
  defaultSpace: VaultSpace
  defaultCurrency?: string
  saving: boolean
  onClose: () => void
  onSubmit: (data: QuickExpenseInput) => Promise<void> | void
}

function getTodayAD(): string {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function QuickExpenseModal({
  open,
  defaultSpace,
  defaultCurrency = 'NPR',
  saving,
  onClose,
  onSubmit,
}: QuickExpenseModalProps) {
  const [vaultSpace, setVaultSpace] = useState<VaultSpace>(defaultSpace)
  const [amountStr, setAmountStr] = useState('')
  const [merchantName, setMerchantName] = useState('')
  const [purchaseDate, setPurchaseDate] = useState(getTodayAD())
  const [category, setCategory] = useState<ExpenseCategory>('other')
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash')
  const [isTaxDeductible, setIsTaxDeductible] = useState(defaultSpace === 'business')
  const [isReimbursable, setIsReimbursable] = useState(false)

  // Collapsed by default so daily expenses take 5 seconds
  const [showDetails, setShowDetails] = useState(false)
  const [itemName, setItemName] = useState('')
  const [warrantyMonths, setWarrantyMonths] = useState(0)
  const [returnWindowDays, setReturnWindowDays] = useState(0)
  const [serialNumber, setSerialNumber] = useState('')
  const [sellerPanVat, setSellerPanVat] = useState('')
  const [invoiceNumber, setInvoiceNumber] = useState('')
  const [vatAmountStr, setVatAmountStr] = useState('')
  const [notes, setNotes] = useState('')

  useEffect(() => {
    if (!open) return
    setVaultSpace(defaultSpace)
    setAmountStr('')
    setMerchantName('')
    setPurchaseDate(getTodayAD())
    setCategory('other')
    setPaymentMethod('cash')
    setIsTaxDeductible(defaultSpace === 'business')
    setIsReimbursable(false)
    setShowDetails(false)
    setItemName('')
    setWarrantyMonths(0)
    setReturnWindowDays(0)
    setSerialNumber('')
    setSellerPanVat('')
    setInvoiceNumber('')
    setVatAmountStr('')
    setNotes('')
  }, [open, defaultSpace])

    useEffect(() => {
    if (!open) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, saving, onClose])

  if (!open) return null

  const totalAmount = Math.max(0, Number(amountStr || 0))
  const vatAmount = Math.max(0, Math.min(totalAmount, Number(vatAmountStr || 0)))

  async function handleFormSubmit(e: React.FormEvent) {
    e.preventDefault()
    const cleanMerchant = merchantName.trim()
    if (!cleanMerchant) return

    await onSubmit({
      vault_space: vaultSpace,
      merchant_name: cleanMerchant,
      item_name: itemName.trim() || cleanMerchant,
      total_amount: totalAmount,
      vat_amount: vatAmount,
      currency: defaultCurrency || 'NPR',
      purchase_date: purchaseDate || getTodayAD(),
      category,
      payment_method: paymentMethod,
      is_tax_deductible: isTaxDeductible,
      is_reimbursable: isReimbursable,
      seller_pan_vat: sellerPanVat.trim(),
      invoice_number: invoiceNumber.trim(),
      warranty_months: Math.max(0, Number(warrantyMonths || 0)),
      return_window_days: Math.max(0, Number(returnWindowDays || 0)),
      serial_number: serialNumber.trim(),
      notes: notes.trim(),
    })
  }

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 bg-black/60 backdrop-blur-[1px] z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <form
        onClick={(e) => e.stopPropagation()}
        onSubmit={handleFormSubmit}
        className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 rounded-t-2xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 max-w-md w-full overflow-hidden shadow-2xl max-h-[92vh] flex flex-col"
      >
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
          <h3 className="font-semibold text-sm flex items-center gap-2">
            <Zap className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            Quick Expense (No Bill Needed)
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-sm overflow-y-auto">
          {/* 1. Personal / Business Scope */}
          <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80">
            {(['personal', 'business'] as const).map((sp) => {
              const active = vaultSpace === sp
              return (
                <button
                  key={sp}
                  type="button"
                  onClick={() => {
                    setVaultSpace(sp)
                    setIsTaxDeductible(sp === 'business')
                  }}
                  className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold capitalize transition ${
                    active
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  {sp === 'business' ? (
                    <Briefcase className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <User className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                  )}
                  {sp}
                </button>
              )
            })}
          </div>

          {/* 2. Amount + Date */}
          <div className="grid grid-cols-5 gap-3">
            <div className="col-span-3">
              <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
                Amount ({defaultCurrency}) *
              </label>
              <input
                type="number"
                inputMode="decimal"
                step="any"
                min="0"
                required
                autoFocus
                placeholder="0.00"
                value={amountStr}
                onChange={(e) => setAmountStr(e.target.value)}
                className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-lg font-bold tracking-tight focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
            <div className="col-span-2">
              <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
                Date
              </label>
              <input
                type="date"
                required
                value={purchaseDate}
                onChange={(e) => setPurchaseDate(e.target.value)}
                className="w-full mt-1 px-2.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
          </div>

          {/* 3. Merchant / Description */}
          <div>
            <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
              Merchant / What did you spend on? *
            </label>
            <input
              required
              placeholder="e.g. Pathao Ride, Bhat-Bhateni, Lunch, WorldLink"
              value={merchantName}
              onChange={(e) => setMerchantName(e.target.value)}
              className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          {/* 4. Payment Method Pills */}
          <div>
            <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
              Paid Via
            </label>
            <div className="flex flex-wrap gap-1.5 mt-1.5">
              {PAYMENT_METHODS.map((pm) => {
                const active = paymentMethod === pm.value
                return (
                  <button
                    key={pm.value}
                    type="button"
                    onClick={() => setPaymentMethod(pm.value)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition ${
                      active
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'bg-slate-50 dark:bg-slate-800/70 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {pm.label}
                  </button>
                )
              })}
            </div>
          </div>

          {/* 5. Category Pills */}
          <div>
            <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
              Category
            </label>
            <div className="flex flex-wrap gap-1.5 mt-1.5">
              {EXPENSE_CATEGORIES.map((cat) => {
                const active = category === cat.value
                return (
                  <button
                    key={cat.value}
                    type="button"
                    onClick={() => setCategory(cat.value)}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-medium border transition ${
                      active
                        ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-slate-900 dark:border-white'
                        : 'bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {cat.label}
                  </button>
                )
              })}
            </div>
          </div>

          {/* 6. Reimbursable & Business Tax Flags */}
          <div className="flex flex-wrap items-center gap-4 pt-1">
            <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={isReimbursable}
                onChange={(e) => setIsReimbursable(e.target.checked)}
                className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
              />
              Reimbursable
            </label>
            {vaultSpace === 'business' && (
              <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isTaxDeductible}
                  onChange={(e) => setIsTaxDeductible(e.target.checked)}
                  className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                />
                Business Expense / Tax Deductible
              </label>
            )}
          </div>

          {/* 7. Optional Drawer: Warranty, PAN/VAT, Notes */}
          <div className="border-t border-slate-200 dark:border-slate-800 pt-3">
            <button
              type="button"
              onClick={() => setShowDetails((v) => !v)}
              className="w-full flex items-center justify-between text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
            >
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                Add Warranty, PAN/VAT or Notes (Optional)
              </span>
              {showDetails ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>

            {showDetails && (
              <div className="mt-3 space-y-3">
                <div>
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
                    Specific Item Name (defaults to Merchant)
                  </label>
                  <input
                    placeholder="e.g. Samsung Microwave, Logitech Mouse"
                    value={itemName}
                    onChange={(e) => setItemName(e.target.value)}
                    className="w-full mt-1 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                      Warranty (Mo)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={warrantyMonths}
                      onChange={(e) => setWarrantyMonths(Number(e.target.value || 0))}
                      className="w-full mt-1 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                      Return (Days)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={returnWindowDays}
                      onChange={(e) => setReturnWindowDays(Number(e.target.value || 0))}
                      className="w-full mt-1 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                      Serial No.
                    </label>
                    <input
                      placeholder="Optional"
                      value={serialNumber}
                      onChange={(e) => setSerialNumber(e.target.value)}
                      className="w-full mt-1 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                      Seller PAN/VAT
                    </label>
                    <input
                      placeholder="9 digits"
                      value={sellerPanVat}
                      onChange={(e) => setSellerPanVat(e.target.value)}
                      className="w-full mt-1 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                      Invoice No.
                    </label>
                    <input
                      placeholder="Optional"
                      value={invoiceNumber}
                      onChange={(e) => setInvoiceNumber(e.target.value)}
                      className="w-full mt-1 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                      VAT ({defaultCurrency})
                    </label>
                    <input
                      type="number"
                      step="any"
                      min="0"
                      placeholder="0"
                      value={vatAmountStr}
                      onChange={(e) => setVatAmountStr(e.target.value)}
                      className="w-full mt-1 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
                    Notes
                  </label>
                  <textarea
                    rows={2}
                    placeholder="Project name, client, or extra details..."
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    className="w-full mt-1 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/80 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving || !merchantName.trim()}
            className="inline-flex items-center gap-2 px-5 py-2 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white shadow-sm transition"
          >
            {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            Save Expense
          </button>
        </div>
      </form>
    </div>
  )
}
