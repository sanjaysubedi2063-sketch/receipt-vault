'use client'

import { BarChart3, Store } from 'lucide-react'
import { type ExpenseCategory, type PaymentMethod } from '@/lib/expense-config'

export interface BreakdownItem<K extends string> {
  count: number
  currencyTotals: Map<string, number>
  rawSum: number
  [key: string]: unknown
}

export interface FinancialOverviewPanelProps {
  recordCount: number
  spaceFilter: 'all' | 'personal' | 'business'
  periodLabel: string
  combinedRawTotal: number
  personalSharePct: number
  businessSharePct: number
  personalSpendSummary: string
  businessSpendSummary: string
  categoryBreakdown: Array<{ categoryKey: ExpenseCategory; category: string; count: number; currencyTotals: Map<string, number>; rawSum: number }>
  maxCategorySum: number
  categoryFilter: 'all' | ExpenseCategory
  onToggleCategoryFilter: (cat: 'all' | ExpenseCategory) => void
  paymentBreakdown: Array<{ methodKey: PaymentMethod; label: string; count: number; currencyTotals: Map<string, number>; rawSum: number }>
  maxPaymentSum: number
  paymentFilter: 'all' | PaymentMethod
  onTogglePaymentFilter: (pm: 'all' | PaymentMethod) => void
  topMerchants: Array<{ merchant: string; count: number; currencyTotals: Map<string, number>; rawSum: number }>
  monthlyTrend: Array<{ monthKey: string; rawSum: number; count: number }>
  maxMonthlySum: number
}

export default function FinancialOverviewPanel({
  recordCount, spaceFilter, periodLabel, combinedRawTotal,
  personalSharePct, businessSharePct, personalSpendSummary, businessSpendSummary,
  categoryBreakdown, maxCategorySum, categoryFilter, onToggleCategoryFilter,
  paymentBreakdown, maxPaymentSum, paymentFilter, onTogglePaymentFilter,
  topMerchants, monthlyTrend, maxMonthlySum,
}: FinancialOverviewPanelProps) {
  return (
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-sm space-y-5">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <span>
                  Nepal Financial Overview ({recordCount} record
                  {recordCount === 1 ? '' : 's'})
                </span>
              </h2>
              <span className="text-xs text-slate-400">
                {spaceFilter === 'all'
                  ? 'All Spaces'
                  : spaceFilter === 'business'
                    ? 'Business Space'
                    : 'Personal Space'}{' '}
                • {periodLabel}
              </span>
            </div>

            {spaceFilter === 'all' && combinedRawTotal > 0 && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-sky-700 dark:text-sky-400">
                    Personal ({personalSharePct}%) • {personalSpendSummary}
                  </span>
                  <span className="font-medium text-purple-700 dark:text-purple-400">
                    Business ({businessSharePct}%) • {businessSpendSummary}
                  </span>
                </div>
                <div className="w-full h-2.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden flex">
                  <div
                    className="h-full bg-sky-500 transition-all"
                    style={{ width: `${personalSharePct}%` }}
                  />
                  <div
                    className="h-full bg-purple-500 transition-all"
                    style={{ width: `${businessSharePct}%` }}
                  />
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {/* Column 1: Spend by Category (Click to Filter) */}
              <div className="space-y-2.5">
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                  Spend by Category
                </p>
                <div className="space-y-2.5">
                  {categoryBreakdown.slice(0, 6).map((cat) => {
                    const pct = Math.max(6, Math.round((cat.rawSum / maxCategorySum) * 100))
                    const amountLabel = Array.from(cat.currencyTotals.entries())
                      .map(
                        ([curr, sum]) =>
                          `${curr} ${sum.toLocaleString(undefined, { maximumFractionDigits: 0 })}`
                      )
                      .join(' • ')
                    const isSelected = categoryFilter === cat.categoryKey

                    return (
                      <button
                        key={cat.categoryKey}
                        type="button"
                        onClick={() =>
                          onToggleCategoryFilter(isSelected ? 'all' : cat.categoryKey)
                        }
                        title="Click to filter ledger by this category"
                        className={`w-full text-left space-y-1 rounded-lg p-1 -m-1 transition ${
                          isSelected
                            ? 'bg-emerald-50 dark:bg-emerald-950/40 ring-1 ring-emerald-400'
                            : 'hover:bg-slate-50 dark:hover:bg-slate-800/60'
                        }`}
                      >
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
                            {cat.category}{' '}
                            <span className="text-slate-400 font-normal">({cat.count})</span>
                          </span>
                          <span className="font-semibold text-slate-700 dark:text-slate-200 shrink-0 ml-2">
                            {amountLabel}
                          </span>
                        </div>
                        <div className="w-full h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-emerald-500 rounded-full transition-all"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </button>
                    )
                  })}
                </div>
              </div>

              {/* Column 2: Spend by Payment Method (Click to Filter) */}
              <div className="space-y-2.5">
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                  Spend by Payment Method
                </p>
                <div className="space-y-2.5">
                  {paymentBreakdown.map((pm) => {
                    const pct = Math.max(6, Math.round((pm.rawSum / maxPaymentSum) * 100))
                    const amountLabel = Array.from(pm.currencyTotals.entries())
                      .map(
                        ([curr, sum]) =>
                          `${curr} ${sum.toLocaleString(undefined, { maximumFractionDigits: 0 })}`
                      )
                      .join(' • ')
                    const isSelected = paymentFilter === pm.methodKey

                    return (
                      <button
                        key={pm.methodKey}
                        type="button"
                        onClick={() =>
                          onTogglePaymentFilter(isSelected ? 'all' : pm.methodKey)
                        }
                        title="Click to filter ledger by this payment method"
                        className={`w-full text-left space-y-1 rounded-lg p-1 -m-1 transition ${
                          isSelected
                            ? 'bg-sky-50 dark:bg-sky-950/40 ring-1 ring-sky-400'
                            : 'hover:bg-slate-50 dark:hover:bg-slate-800/60'
                        }`}
                      >
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium text-slate-800 dark:text-slate-200">
                            {pm.label}{' '}
                            <span className="text-slate-400 font-normal">({pm.count})</span>
                          </span>
                          <span className="font-semibold text-slate-700 dark:text-slate-200">
                            {amountLabel}
                          </span>
                        </div>
                        <div className="w-full h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-sky-500 rounded-full transition-all"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </button>
                    )
                  })}
                </div>
              </div>

              {/* Column 3: Top Merchants & Monthly Trend */}
              <div className="space-y-4">
                <div className="space-y-2">
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                    <Store className="w-3.5 h-3.5 text-slate-400" />
                    <span>Top Merchants</span>
                  </p>
                  <div className="grid grid-cols-1 gap-2">
                    {topMerchants.slice(0, 3).map((m) => {
                      const amountLabel = Array.from(m.currencyTotals.entries())
                        .map(
                          ([curr, sum]) =>
                            `${curr} ${sum.toLocaleString(undefined, { maximumFractionDigits: 0 })}`
                        )
                        .join(' • ')
                      return (
                        <div
                          key={m.merchant}
                          className="bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-medium text-slate-800 dark:text-slate-200 truncate">
                              {m.merchant}
                            </p>
                            <p className="text-[11px] text-slate-400">
                              {m.count} bill{m.count === 1 ? '' : 's'}
                            </p>
                          </div>
                          <span className="text-xs font-semibold text-slate-700 dark:text-slate-200 shrink-0">
                            {amountLabel}
                          </span>
                        </div>
                      )
                    })}
                  </div>
                </div>

                {monthlyTrend.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                      Monthly Spend Trend
                    </p>
                    <div className="grid grid-cols-6 gap-2 items-end h-20 pt-2 px-1 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-lg">
                      {monthlyTrend.map((m) => {
                        const barHeight = Math.max(14, Math.round((m.rawSum / maxMonthlySum) * 100))
                        return (
                          <div
                            key={m.monthKey}
                            title={`${m.monthKey}: ${m.rawSum.toLocaleString()} (${m.count} receipts)`}
                            className="flex flex-col items-center justify-end h-full pb-1.5 gap-1"
                          >
                            <div
                              className="w-full max-w-[26px] bg-slate-800 dark:bg-emerald-500 rounded-t transition-all"
                              style={{ height: `${barHeight}%` }}
                            />
                            <span className="text-[10px] text-slate-500 dark:text-slate-400 font-medium">
                              {m.monthKey.slice(5)}
                            </span>
                          </div>
                        )
                      })}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </section>
  )
}
