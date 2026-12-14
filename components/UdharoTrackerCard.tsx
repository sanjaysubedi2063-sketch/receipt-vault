'use client'

import { useState } from 'react'
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  ExternalLink,
  Users,
  Wallet,
} from 'lucide-react'
import { formatBsShort } from '@/lib/bikram-sambat'
import {
  buildUdharoNudgeText,
  type UdharoEntry,
  type UdharoSummary,
} from '@/lib/split-ledger'

interface UdharoTrackerCardProps {
  summary: UdharoSummary
  settlingKey: string | null
  onToggleSettle: (receiptId: string, participantId: string) => void
  onToast: (msg: string) => void
}

export default function UdharoTrackerCard({
  summary,
  settlingKey,
  onToggleSettle,
  onToast,
}: UdharoTrackerCardProps) {
  const [showSettled, setShowSettled] = useState(false)
  const [expanded, setExpanded] = useState(false)

  if (summary.pendingEntries.length === 0 && summary.settledEntries.length === 0) {
    return null
  }

  const totalLabel =
    summary.pendingTotals.length > 0
      ? summary.pendingTotals
          .map((t) => `${t.currency} ${Math.round(t.amount).toLocaleString()}`)
          .join(' · ')
      : 'All settled'

  const activeList = showSettled ? summary.settledEntries : summary.pendingEntries
  const visible = expanded ? activeList : activeList.slice(0, 4)

  async function handleCopyNudge(e: UdharoEntry) {
    const text = buildUdharoNudgeText({
      personName: e.personName,
      amount: e.amount,
      currency: e.currency,
      title: e.title,
      purchaseDate: e.purchaseDate,
    })
    try {
      await navigator.clipboard.writeText(text)
      onToast(`Copied settlement note for ${e.personName}`)
    } catch {
      onToast('Clipboard permission blocked.')
    }
  }

  function openWhatsAppNudge(e: UdharoEntry) {
    const text = buildUdharoNudgeText({
      personName: e.personName,
      amount: e.amount,
      currency: e.currency,
      title: e.title,
      purchaseDate: e.purchaseDate,
    })
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer')
  }

  return (
    <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 shadow-sm space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="p-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400">
            <Wallet className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Split Bills &amp; Udharo (Owed to You)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {summary.pendingEntries.length > 0
                ? `${summary.pendingEntries.length} pending · Personal Spend auto-adjusted to your net share`
                : `${summary.settledEntries.length} settled split record${summary.settledEntries.length === 1 ? '' : 's'}`}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span
            className={`px-2.5 py-1 rounded-full text-xs font-bold border ${
              summary.pendingEntries.length > 0
                ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
            }`}
          >
            Owed: {totalLabel}
          </span>
          {summary.settledEntries.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setShowSettled((v) => !v)
                setExpanded(false)
              }}
              className="text-xs font-medium px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              {showSettled
                ? `Pending (${summary.pendingEntries.length})`
                : `Settled (${summary.settledEntries.length})`}
            </button>
          )}
        </div>
      </div>

      {!showSettled && summary.personTotals.length > 1 && (
        <div className="flex flex-wrap gap-1.5">
          {summary.personTotals.map((p) => (
            <span
              key={`${p.name}_${p.currency}`}
              className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
            >
              <Users className="w-3 h-3 text-slate-400" />
              {p.name}: {p.currency} {Math.round(p.amount).toLocaleString()}
              {p.count > 1 ? ` (${p.count} bills)` : ''}
            </span>
          ))}
        </div>
      )}

      {visible.length === 0 ? (
        <p className="text-xs text-slate-500 dark:text-slate-400">
          No pending split balances right now.
        </p>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {visible.map((e) => {
            const bsDate = formatBsShort(e.purchaseDate)
            const bsSettled = e.settledAt ? formatBsShort(e.settledAt.slice(0, 10)) : ''
            const busy = settlingKey === e.key
            return (
              <div
                key={e.key}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-3 flex items-start justify-between gap-3"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                      {e.personName}
                    </span>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      · {e.title}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Bill: {bsDate ? `${bsDate} (${e.purchaseDate})` : e.purchaseDate}
                    {e.settledAt
                      ? ` · Paid ${bsSettled || e.settledAt.slice(0, 10)}`
                      : ''}
                  </p>
                  {!e.settledAt && (
                    <div className="flex items-center gap-1.5 pt-1">
                      <button
                        type="button"
                        onClick={() => handleCopyNudge(e)}
                        className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        <Copy className="w-3 h-3" />
                        Copy Nudge
                      </button>
                      <button
                        type="button"
                        onClick={() => openWhatsAppNudge(e)}
                        className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-md border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/40"
                      >
                        <ExternalLink className="w-3 h-3" />
                        WhatsApp
                      </button>
                    </div>
                  )}
                </div>

                <div className="text-right shrink-0 space-y-1.5">
                  <p className="text-xs font-bold text-slate-900 dark:text-slate-100">
                    {e.currency} {Math.round(e.amount).toLocaleString()}
                  </p>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onToggleSettle(e.receiptId, e.participantId)}
                    className={`inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-1 rounded-lg transition disabled:opacity-50 ${
                      e.settledAt
                        ? 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-300 dark:hover:bg-slate-600'
                        : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                    }`}
                  >
                    <CheckCircle2 className="w-3 h-3" />
                    {busy ? 'Saving...' : e.settledAt ? 'Undo' : 'Mark Settled'}
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {activeList.length > 4 && (
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="text-xs font-medium text-emerald-600 dark:text-emerald-400 hover:underline inline-flex items-center gap-1"
        >
          {expanded ? (
            <>
              Show fewer <ChevronUp className="w-3.5 h-3.5" />
            </>
          ) : (
            <>
              Show all {activeList.length} records <ChevronDown className="w-3.5 h-3.5" />
            </>
          )}
        </button>
      )}
    </section>
  )
}
