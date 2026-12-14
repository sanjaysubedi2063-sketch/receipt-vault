'use client'

import React from 'react'
import { Briefcase, Layers, Pencil, User, X } from 'lucide-react'
import { EXPENSE_CATEGORIES, PAYMENT_METHODS, normalizeCategory, normalizePaymentMethod, type PaymentMethod } from '@/lib/expense-config'

export interface EditDraft {
  id: string
  receipt_id: string
  item_name: string
  serial_number: string
  warranty_months: number
  return_window_days: number
  notes: string
  merchant_name: string
  seller_pan_vat: string
  invoice_number: string
  purchase_date: string
  taxable_amount: number
  vat_amount: number
  total_amount: number
  currency: string
  category: string
  payment_method: PaymentMethod
  vault_space: 'personal' | 'business'
  is_tax_deductible: boolean
  is_reimbursable: boolean
}

const MODAL_WARRANTY_PRESETS = [
  { label: 'Receipt Only', months: 0, returnDays: 0 },
  { label: '7d Return', months: 0, returnDays: 7 },
  { label: '1 Yr (12m)', months: 12, returnDays: 7 },
  { label: '2 Yr (24m)', months: 24, returnDays: 7 },
  { label: '5 Yr (60m)', months: 60, returnDays: 7 },
] as const

export interface EditExpenseModalProps {
  editingItem: EditDraft | null
  onChange: (updated: EditDraft) => void
  onClose: () => void
  onSubmit: (e: React.FormEvent) => void | Promise<void>
  onAddSiblingItem: () => void | Promise<void>
  addingSiblingItem: boolean
  updatingItem: boolean
}

export default function EditExpenseModal({
  editingItem, onChange, onClose, onSubmit, onAddSiblingItem, addingSiblingItem, updatingItem,
}: EditExpenseModalProps) {
  if (!editingItem) return null
  return (
        <div
          onClick={() => onClose()}
          className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={onSubmit}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-md w-full overflow-hidden shadow-xl max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100">
              <h3 className="font-semibold text-sm flex items-center gap-2">
                <Pencil className="w-4 h-4 text-emerald-600" />
                Edit Vault Item, Category & Tax Info
              </h3>
              <button
                type="button"
                onClick={() => onClose()}
                className="p-1 text-slate-400 hover:text-slate-700 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-3.5 text-sm">
              <div>
                <label className="text-xs font-medium text-slate-600 dark:text-slate-300">Vault Space</label>
                <div className="grid grid-cols-2 gap-2 mt-1">
                  <button
                    type="button"
                    onClick={() => onChange({ ...editingItem, vault_space: 'personal' })}
                    className={`py-1.5 px-3 rounded-lg border text-xs font-medium flex items-center justify-center gap-1.5 ${
                      editingItem.vault_space === 'personal'
                        ? 'bg-slate-900 dark:bg-emerald-600 text-white border-slate-900 dark:border-emerald-600'
                        : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700'
                    }`}
                  >
                    <User className="w-3.5 h-3.5" />
                    Personal
                  </button>
                  <button
                    type="button"
                    onClick={() => onChange({ ...editingItem, vault_space: 'business' })}
                    className={`py-1.5 px-3 rounded-lg border text-xs font-medium flex items-center justify-center gap-1.5 ${
                      editingItem.vault_space === 'business'
                        ? 'bg-slate-900 dark:bg-emerald-600 text-white border-slate-900 dark:border-emerald-600'
                        : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700'
                    }`}
                  >
                    <Briefcase className="w-3.5 h-3.5" />
                    Business
                  </button>
                </div>
              </div>

              <div>
                <label className="text-xs font-medium text-slate-600 dark:text-slate-300">Item Name</label>
                <input
                  required
                  value={editingItem.item_name}
                  onChange={(e) => onChange({ ...editingItem, item_name: e.target.value })}
                  className="w-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 rounded-lg px-3 py-1.5 mt-1"
                />
              </div>

              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-medium text-slate-400 mr-1">
                    Quick Coverage Presets:
                  </span>
                  {MODAL_WARRANTY_PRESETS.map((preset) => {
                    const active =
                      editingItem.warranty_months === preset.months &&
                      editingItem.return_window_days === preset.returnDays
                    return (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() =>
                          onChange({
                            ...editingItem,
                            warranty_months: preset.months,
                            return_window_days: preset.returnDays,
                          })
                        }
                        className={`px-2 py-0.5 rounded-full text-[11px] font-medium border transition ${
                          active
                            ? 'bg-slate-900 dark:bg-emerald-600 text-white border-slate-900 dark:border-emerald-600'
                            : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
                        }`}
                      >
                        {preset.label}
                      </button>
                    )
                  })}
                </div>

                <div className="grid grid-cols-3 gap-2.5">
                  <div>
                    <label className="text-xs font-medium text-slate-600 dark:text-slate-300">Warranty (Mo)</label>
                    <input
                      type="number"
                      min={0}
                      value={editingItem.warranty_months}
                      onChange={(e) =>
                        onChange({
                          ...editingItem,
                          warranty_months: Number(e.target.value || 0),
                        })
                      }
                      className="w-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 rounded-lg px-3 py-1.5 mt-1"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-slate-600 dark:text-slate-300">Return (Days)</label>
                    <input
                      type="number"
                      min={0}
                      value={editingItem.return_window_days}
                      onChange={(e) =>
                        onChange({
                          ...editingItem,
                          return_window_days: Number(e.target.value || 0),
                        })
                      }
                      className="w-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 rounded-lg px-3 py-1.5 mt-1"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-slate-600 dark:text-slate-300">Serial No.</label>
                    <input
                      placeholder="Optional"
                      value={editingItem.serial_number}
                      onChange={(e) =>
                        onChange({ ...editingItem, serial_number: e.target.value })
                      }
                      className="w-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 rounded-lg px-3 py-1.5 mt-1"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  Service Center / Claim Notes
                </label>
                <textarea
                  rows={2}
                  placeholder="e.g. Authorized service center phone, claim ticket ID, or coverage terms..."
                  value={editingItem.notes}
                  onChange={(e) => onChange({ ...editingItem, notes: e.target.value })}
                  className="w-full border rounded-lg px-3 py-1.5 mt-1 text-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-300">Store / Seller Name</label>
                  <input
                    required
                    value={editingItem.merchant_name}
                    onChange={(e) =>
                      onChange({ ...editingItem, merchant_name: e.target.value })
                    }
                    className="w-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 rounded-lg px-3 py-1.5 mt-1"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-300">Category</label>
                  <select
                    value={normalizeCategory(editingItem.category)}
                    onChange={(e) => onChange({ ...editingItem, category: e.target.value })}
                    className="w-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 rounded-lg px-3 py-1.5 mt-1"
                  >
                    {EXPENSE_CATEGORIES.map((cat) => (
                      <option key={cat.value} value={cat.value}>
                        {cat.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="text-xs font-medium text-slate-600 dark:text-slate-300">Paid Via</label>
                <div className="flex flex-wrap gap-1.5 mt-1.5">
                  {PAYMENT_METHODS.map((pm) => {
                    const active = normalizePaymentMethod(editingItem.payment_method) === pm.value
                    return (
                      <button
                        key={pm.value}
                        type="button"
                        onClick={() =>
                          onChange({ ...editingItem, payment_method: pm.value })
                        }
                        className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition ${
                          active
                            ? 'bg-emerald-600 text-white border-emerald-600'
                            : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
                        }`}
                      >
                        {pm.label}
                      </button>
                    )
                  })}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-300">Seller PAN / VAT No.</label>
                  <input
                    placeholder="9-digit PAN/VAT"
                    value={editingItem.seller_pan_vat}
                    onChange={(e) =>
                      onChange({ ...editingItem, seller_pan_vat: e.target.value })
                    }
                    className="w-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 rounded-lg px-3 py-1.5 mt-1"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-300">Invoice / Bill No.</label>
                  <input
                    placeholder="Optional"
                    value={editingItem.invoice_number}
                    onChange={(e) =>
                      onChange({ ...editingItem, invoice_number: e.target.value })
                    }
                    className="w-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 rounded-lg px-3 py-1.5 mt-1"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-300">Purchase Date (AD)</label>
                  <input
                    type="date"
                    required
                    value={editingItem.purchase_date}
                    onChange={(e) =>
                      onChange({ ...editingItem, purchase_date: e.target.value })
                    }
                    className="w-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 rounded-lg px-3 py-1.5 mt-1"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                    Taxable ({editingItem.currency})
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="any"
                    value={editingItem.taxable_amount}
                    onChange={(e) => {
                      const taxable = Number(e.target.value || 0)
                      onChange({
                        ...editingItem,
                        taxable_amount: taxable,
                        total_amount: Number((taxable + editingItem.vat_amount).toFixed(2)),
                      })
                    }}
                    className="w-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 rounded-lg px-3 py-1.5 mt-1"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                      VAT ({editingItem.currency})
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        const vat13 = Number((editingItem.taxable_amount * 0.13).toFixed(2))
                        onChange({
                          ...editingItem,
                          vat_amount: vat13,
                          total_amount: Number((editingItem.taxable_amount + vat13).toFixed(2)),
                        })
                      }}
                      className="text-[11px] text-blue-600 hover:underline font-medium"
                    >
                      Calc 13%
                    </button>
                  </div>
                  <input
                    type="number"
                    min={0}
                    step="any"
                    value={editingItem.vat_amount}
                    onChange={(e) => {
                      const vat = Number(e.target.value || 0)
                      onChange({
                        ...editingItem,
                        vat_amount: vat,
                        total_amount: Number((editingItem.taxable_amount + vat).toFixed(2)),
                      })
                    }}
                    className="w-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 rounded-lg px-3 py-1.5 mt-1"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                    Grand Total ({editingItem.currency})
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="any"
                    value={editingItem.total_amount}
                    onChange={(e) =>
                      onChange({
                        ...editingItem,
                        total_amount: Number(e.target.value || 0),
                      })
                    }
                    className="w-full border rounded-lg px-3 py-1.5 mt-1 font-semibold"
                  />
                </div>
              </div>

              <div className="space-y-2 pt-1">
                <label className="flex items-center gap-2 text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editingItem.is_tax_deductible}
                    onChange={(e) =>
                      onChange({ ...editingItem, is_tax_deductible: e.target.checked })
                    }
                    className="rounded border-slate-300"
                  />
                  Mark as business / PAN-VAT tax-deductible expense
                </label>
                <label className="flex items-center gap-2 text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editingItem.is_reimbursable}
                    onChange={(e) =>
                      onChange({ ...editingItem, is_reimbursable: e.target.checked })
                    }
                    className="rounded border-slate-300"
                  />
                  Mark as reimbursable expense
                </label>
              </div>
            </div>

            <div className="px-5 py-3 bg-slate-50 border-t flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={onAddSiblingItem}
                disabled={addingSiblingItem || updatingItem}
                title="Add another product covered under this same receipt"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-white text-slate-700 border border-slate-300 hover:bg-slate-100 disabled:opacity-50"
              >
                <Layers className="w-3.5 h-3.5 text-emerald-600" />
                {addingSiblingItem ? 'Adding...' : '+ Add Item to Bill'}
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onClose()}
                  className="px-4 py-1.5 rounded-lg text-sm text-slate-600 hover:bg-slate-200"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={updatingItem}
                  className="bg-emerald-600 text-white px-4 py-1.5 rounded-lg text-sm font-medium hover:bg-emerald-700 disabled:opacity-50"
                >
                  {updatingItem ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </div>
          </form>
        </div>
  )
}
