'use client'

import { useEffect, useState } from 'react'
import {
  CheckCircle2,
  Circle,
  Copy,
  ExternalLink,
  Loader2,
  Plus,
  Trash2,
  Users,
  X,
} from 'lucide-react'
import {
  buildUdharoNudgeText,
  parseReceiptSplit,
  type ReceiptSplitData,
  type SplitParticipant,
} from '@/lib/split-ledger'

export interface SplitModalTarget {
  receiptId: string
  title: string
  merchantName: string
  purchaseDate: string
  totalAmount: number
  currency: string
  notes?: string | null
}

interface SplitBillModalProps {
  target: SplitModalTarget | null
  saving: boolean
  onClose: () => void
  onSave: (receiptId: string, split: ReceiptSplitData | null) => Promise<void>
  onToast: (msg: string) => void
}

function makeRow(name = '', amount = 0): SplitParticipant {
  return {
    id: `sp_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    name,
    amount: Number(amount.toFixed(2)),
    settledAt: null,
  }
}

export default function SplitBillModal({
  target,
  saving,
  onClose,
  onSave,
  onToast,
}: SplitBillModalProps) {
  const [rows, setRows] = useState<SplitParticipant[]>([])

  useEffect(() => {
    if (!target) return
    const { split } = parseReceiptSplit(target.notes)
    if (split && split.participants.length > 0) {
      setRows(split.participants.map((p) => ({ ...p })))
    } else {
      const half = Number((target.totalAmount / 2).toFixed(2))
      setRows([makeRow('', half)])
    }
  }, [target])

  if (!target) return null

  const total = Math.max(0, Number(target.totalAmount) || 0)
  const curr = (target.currency || 'NPR').toUpperCase()
  const othersSum = rows.reduce((s, r) => s + (Math.max(0, Number(r.amount) || 0)), 0)
  const yourShare = Math.max(0, Number((total - othersSum).toFixed(2)))
  const overAllocated = othersSum > total + 0.01

  function applyEqualSplit(peopleIncludingYou: number) {
    const friendsCount = Math.max(1, peopleIncludingYou - 1)
    const share = Number((total / peopleIncludingYou).toFixed(2))
    setRows((prev) => {
      const next: SplitParticipant[] = []
      for (let i = 0; i < friendsCount; i++) {
        const existing = prev[i]
        next.push(
          existing
            ? { ...existing, amount: share }
            : makeRow(`Friend ${i + 1}`, share)
        )
      }
      return next
    })
  }

  function addFriend() {
    const nextCount = rows.length + 2
    const share = Number((total / nextCount).toFixed(2))
    setRows((prev) => [
      ...prev.map((r) => ({ ...r, amount: share })),
      makeRow('', share),
    ])
  }

  function updateRow(id: string, patch: Partial<SplitParticipant>) {
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)))
  }

  function removeRow(id: string) {
    setRows((prev) => prev.filter((r) => r.id !== id))
  }

  async function handleCopyNudge(r: SplitParticipant) {
    if (!target || !r.name.trim() || !(r.amount > 0)) return
    const text = buildUdharoNudgeText({
      personName: r.name.trim(),
      amount: r.amount,
      currency: curr,
      title: target.title || target.merchantName,
      purchaseDate: target.purchaseDate,
    })
    try {
      await navigator.clipboard.writeText(text)
      onToast(`Copied reminder for ${r.name.trim()}`)
    } catch {
      onToast('Clipboard permission blocked.')
    }
  }

  function handleWhatsApp(r: SplitParticipant) {
    if (!target || !r.name.trim() || !(r.amount > 0)) return
    const text = buildUdharoNudgeText({
      personName: r.name.trim(),
      amount: r.amount,
      currency: curr,
      title: target.title || target.merchantName,
      purchaseDate: target.purchaseDate,
    })
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer')
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!target) return
    const cleaned = rows
      .map((r) => ({
        ...r,
        name: r.name.trim(),
        amount: Number(Math.max(0, Number(r.amount) || 0).toFixed(2)),
      }))
      .filter((r) => r.name.length > 0 && r.amount > 0)

    if (cleaned.length === 0) {
      await onSave(target.receiptId, null)
      return
    }
    await onSave(target.receiptId, { participants: cleaned })
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
          <div className="min-w-0 flex items-center gap-2">
            <Users className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                Split Bill &amp; Udharo — {target.title}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Total Bill: {curr} {Math.round(total).toLocaleString()} · {target.merchantName}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 max-h-[80vh] overflow-y-auto">
          {/* Quick Split Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              Quick equal split (including you):
            </span>
            <div className="flex items-center gap-1.5">
              {[2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => applyEqualSplit(n)}
                  className="px-2.5 py-1 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:border-emerald-500 hover:text-emerald-600"
                >
                  ÷{n}
                </button>
              ))}
            </div>
          </div>

          {/* Summary Strip */}
          <div className="grid grid-cols-2 gap-2.5">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 p-3">
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Your Net Share
              </p>
              <p className="text-base font-bold text-slate-900 dark:text-slate-100">
                {curr} {Math.round(yourShare).toLocaleString()}
              </p>
            </div>
            <div className="rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50/70 dark:bg-emerald-950/30 p-3">
              <p className="text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                Others&apos; Shares
              </p>
              <p className="text-base font-bold text-emerald-800 dark:text-emerald-200">
                {curr} {Math.round(othersSum).toLocaleString()}
              </p>
            </div>
          </div>

          {overAllocated && (
            <p className="text-xs font-medium text-rose-600 dark:text-rose-400">
              Others&apos; shares exceed the total bill ({curr} {Math.round(total).toLocaleString()}). Reduce amounts before saving.
            </p>
          )}

          {/* Participant Rows */}
          <div className="space-y-2.5">
            {rows.map((r) => (
              <div
                key={r.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 p-2.5 bg-slate-50/50 dark:bg-slate-800/30 space-y-2"
              >
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      updateRow(r.id, {
                        settledAt: r.settledAt ? null : new Date().toISOString(),
                      })
                    }
                    title={r.settledAt ? 'Marked Settled (click to undo)' : 'Mark Settled'}
                    className={`shrink-0 ${
                      r.settledAt
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-slate-400 hover:text-emerald-600'
                    }`}
                  >
                    {r.settledAt ? (
                      <CheckCircle2 className="w-4 h-4" />
                    ) : (
                      <Circle className="w-4 h-4" />
                    )}
                  </button>
                  <input
                    type="text"
                    value={r.name}
                    onChange={(e) => updateRow(r.id, { name: e.target.value })}
                    placeholder="Friend / Person name"
                    className="flex-1 min-w-0 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100"
                  />
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={r.amount || ''}
                    onChange={(e) => updateRow(r.id, { amount: Number(e.target.value) || 0 })}
                    placeholder={curr}
                    className="w-28 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs text-right font-semibold text-slate-900 dark:text-slate-100"
                  />
                  <button
                    type="button"
                    onClick={() => removeRow(r.id)}
                    title="Remove person"
                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                {r.name.trim() && r.amount > 0 && !r.settledAt && (
                  <div className="flex items-center justify-end gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleCopyNudge(r)}
                      className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800"
                    >
                      <Copy className="w-3 h-3" />
                      Copy Nudge
                    </button>
                    <button
                      type="button"
                      onClick={() => handleWhatsApp(r)}
                      className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
                    >
                      <ExternalLink className="w-3 h-3" />
                      WhatsApp
                    </button>
                  </div>
                )}
              </div>
            ))}

            <button
              type="button"
              onClick={addFriend}
              className="w-full py-2 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:border-emerald-500 hover:text-emerald-600 inline-flex items-center justify-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Person &amp; Re-Split Equally
            </button>
          </div>

          <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              disabled={saving}
              onClick={() => onSave(target.receiptId, null)}
              className="text-xs font-medium text-rose-600 dark:text-rose-400 hover:underline disabled:opacity-50"
            >
              Clear Split
            </button>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving || overAllocated}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold disabled:opacity-50"
              >
                {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Save Split
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  )
}
