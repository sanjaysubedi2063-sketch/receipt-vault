'use client'

import { useState } from 'react'
import { AlertTriangle, CalendarClock, ChevronDown, ChevronUp, Repeat, TrendingUp } from 'lucide-react'
import { formatBsShort } from '@/lib/bikram-sambat'
import { type RecurringRadarSummary } from '@/lib/recurring-radar'

export default function RecurringBillsCard({ summary }: { summary: RecurringRadarSummary }) {
  const [expanded, setExpanded] = useState(false)
  if (summary.bills.length === 0) return null

  const visible = expanded ? summary.bills : summary.bills.slice(0, 4)
  const monthlyLabel = summary.monthlyTotals
    .map((t) => `${t.currency} ${Math.round(t.amount).toLocaleString()}/mo`)
    .join(' · ')

  return (
    <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 shadow-sm space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="p-1.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400">
            <Repeat className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Recurring Bills &amp; Price-Drift Radar
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {summary.bills.length} detected · Est. {monthlyLabel}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-medium">
          {summary.overdueCount > 0 && (
            <span className="px-2 py-0.5 rounded-full bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800">
              {summary.overdueCount} overdue
            </span>
          )}
          {summary.dueSoonCount > 0 && (
            <span className="px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
              {summary.dueSoonCount} due soon
            </span>
          )}
          {summary.priceCreepCount > 0 && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-orange-50 dark:bg-orange-950/50 text-orange-700 dark:text-orange-300 border border-orange-200 dark:border-orange-800">
              <TrendingUp className="w-3 h-3" /> {summary.priceCreepCount} price jump
            </span>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
        {visible.map((b) => {
          const bsDue = formatBsShort(b.nextDueDate)
          const dueText = b.daysUntilDue < 0
            ? `${Math.abs(b.daysUntilDue)}d overdue`
            : b.daysUntilDue === 0 ? 'Due today' : `In ${b.daysUntilDue}d`
          const badgeCls = b.status === 'overdue'
            ? 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300'
            : b.status === 'due-soon'
              ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
              : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
          return (
            <div key={b.key} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-3 flex items-start justify-between gap-3">
              <div className="min-w-0 space-y-1">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">{b.merchant}</span>
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-200/80 dark:bg-slate-700 text-slate-600 dark:text-slate-300">{b.cadenceLabel}</span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1">
                  <CalendarClock className="w-3 h-3 shrink-0" />
                  <span>Next: {bsDue ? `${bsDue} (${b.nextDueDate})` : b.nextDueDate}</span>
                </p>
                {b.isPriceCreep && (
                  <p className="text-[11px] font-medium text-orange-700 dark:text-orange-300 flex items-center gap-1">
                    <AlertTriangle className="w-3 h-3 shrink-0" />
                    <span>+{b.driftPct}% vs avg ({b.currency} {Math.round(b.baselineAmount).toLocaleString()})</span>
                  </p>
                )}
              </div>
              <div className="text-right shrink-0 space-y-1">
                <p className="text-xs font-bold text-slate-900 dark:text-slate-100">
                  {b.currency} {Math.round(b.latestAmount).toLocaleString()}
                </p>
                <span className={`inline-block text-[10px] font-semibold px-1.5 py-0.5 rounded ${badgeCls}`}>
                  {dueText}
                </span>
              </div>
            </div>
          )
        })}
      </div>

      {summary.bills.length > 4 && (
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline inline-flex items-center gap-1"
        >
          {expanded ? (<>Show fewer <ChevronUp className="w-3.5 h-3.5" /></>) : (<>Show all {summary.bills.length} recurring bills <ChevronDown className="w-3.5 h-3.5" /></>)}
        </button>
      )}
    </section>
  )
}
