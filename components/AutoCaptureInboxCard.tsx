'use client'

import { useCallback, useEffect, useState } from 'react'
import { BellRing, Check, ClipboardPaste, Loader2, Settings2, ShieldCheck, Sparkles, Trash2, X } from 'lucide-react'
import { formatBsShort } from '@/lib/bikram-sambat'
import { EXPENSE_CATEGORIES, PAYMENT_METHODS, type ExpenseCategory, type PaymentMethod, type VaultSpace } from '@/lib/expense-config'
import { parseNepalAlert, type ParsedNepalAlert, type RawCapturedAlert } from '@/lib/nepal-alert-parser'

interface NotifyStatus {
  supported: boolean
  permissionGranted: boolean
  enabled: boolean
  pendingCount: number
}

interface NotifyPluginHandle {
  getStatus: () => Promise<NotifyStatus>
  openPermissionSettings: () => Promise<NotifyStatus>
  setEnabled: (opts: { enabled: boolean }) => Promise<NotifyStatus>
  getPendingAlerts: () => Promise<{ alerts?: RawCapturedAlert[] }>
  dismissAlert: (opts: { id: string }) => Promise<NotifyStatus>
  addListener?: (eventName: string, cb: (data: RawCapturedAlert) => void) => Promise<{ remove: () => Promise<void> }>
}

function getNativeNotifyPlugin(): NotifyPluginHandle | null {
  if (typeof window === 'undefined') return null
  const cap = (window as unknown as {
    Capacitor?: { isNativePlatform?: () => boolean; getPlatform?: () => string; Plugins?: { ReceiptVaultNotify?: NotifyPluginHandle } }
  }).Capacitor
  if (cap?.isNativePlatform?.() && cap?.getPlatform?.() === 'android' && cap?.Plugins?.ReceiptVaultNotify) {
    return cap.Plugins.ReceiptVaultNotify
  }
  return null
}

interface Props {
  defaultSpace: VaultSpace
  onApproveDraft: (draft: ParsedNepalAlert) => Promise<boolean>
  onToast: (msg: string) => void
}

export default function AutoCaptureInboxCard({ defaultSpace, onApproveDraft, onToast }: Props) {
  const [nativeOk, setNativeOk] = useState(false)
  const [granted, setGranted] = useState(false)
  const [enabled, setEnabled] = useState(false)
  const [toggling, setToggling] = useState(false)
  const [drafts, setDrafts] = useState<ParsedNepalAlert[]>([])
  const [savingId, setSavingId] = useState<string | null>(null)
  const [showPaste, setShowPaste] = useState(false)
  const [pasteText, setPasteText] = useState('')

  const syncNative = useCallback(async () => {
    const p = getNativeNotifyPlugin()
    if (!p) { setNativeOk(false); return }
    setNativeOk(true)
    try {
      const st = await p.getStatus()
      setGranted(Boolean(st?.permissionGranted))
      setEnabled(Boolean(st?.enabled))
      const res = await p.getPendingAlerts()
      const parsed = (Array.isArray(res?.alerts) ? res.alerts : [])
        .map((r) => parseNepalAlert(r, defaultSpace))
        .filter((x): x is ParsedNepalAlert => Boolean(x))
      setDrafts((prev) => {
        const manual = prev.filter((d) => d.id.startsWith('manual_'))
        const byId = new Map(prev.map((d) => [d.id, d]))
        return [...manual, ...parsed.map((x) => byId.get(x.id) || x)]
      })
    } catch {}
  }, [defaultSpace])

  useEffect(() => {
    syncNative()
    const p = getNativeNotifyPlugin()
    let unsub: (() => Promise<void>) | null = null
    if (typeof p?.addListener === 'function') {
      try {
        const listenerRes = p.addListener('notificationCaptured', (raw) => {
          const parsed = parseNepalAlert(raw, defaultSpace)
          if (parsed) setDrafts((prev) => (prev.some((d) => d.id === parsed.id) ? prev : [parsed, ...prev]))
        }) as unknown as { then?: (fn: (h: { remove?: () => Promise<void> }) => void) => { catch?: (fn: () => void) => void }; remove?: () => Promise<void> } | undefined
        if (listenerRes && typeof listenerRes.then === 'function') {
          const chained = listenerRes.then((h) => {
            if (h && typeof h.remove === 'function') unsub = h.remove
          })
          if (chained && typeof chained.catch === 'function') chained.catch(() => {})
        } else if (listenerRes && typeof listenerRes.remove === 'function') {
          unsub = listenerRes.remove
        }
      } catch {}
    }
    const onVis = () => { if (document.visibilityState === 'visible') syncNative() }
    window.addEventListener('focus', syncNative)
    document.addEventListener('visibilitychange', onVis)
    return () => {
      window.removeEventListener('focus', syncNative)
      document.removeEventListener('visibilitychange', onVis)
      if (unsub) unsub().catch(() => {})
    }
  }, [syncNative, defaultSpace])

  async function handleGrant() {
    const p = getNativeNotifyPlugin()
    if (!p) return
    try {
      await p.openPermissionSettings()
      onToast('Enable "ReceiptVault Auto-Capture", then return here.')
    } catch (e: unknown) {
      onToast(e instanceof Error ? e.message : 'Could not open settings.')
    }
  }

  async function handleToggle() {
    const p = getNativeNotifyPlugin()
    if (!p) return
    if (!granted) { await handleGrant(); return }
    setToggling(true)
    try {
      const st = await p.setEnabled({ enabled: !enabled })
      setGranted(Boolean(st?.permissionGranted))
      setEnabled(Boolean(st?.enabled))
      onToast(st?.enabled ? '0-Tap Auto-Capture ON (stays private on-device).' : '0-Tap Auto-Capture paused.')
    } catch { onToast('Could not toggle auto-capture.') } finally { setToggling(false) }
  }

  function handleParseSms() {
    const text = pasteText.trim()
    if (!text) return
    const parsed = parseNepalAlert({ id: `manual_${Date.now()}`, packageName: 'manual.paste', appLabel: 'Pasted Alert', title: '', text, postedAt: Date.now() }, defaultSpace)
    if (!parsed) { onToast('No debit amount found (OTPs and credit alerts are ignored).'); return }
    setDrafts((prev) => [parsed, ...prev])
    setPasteText('')
    setShowPaste(false)
    onToast(`Parsed ${parsed.currency} ${Math.round(parsed.amount).toLocaleString()} - tap Approve to log.`)
  }

  const updateDraft = (id: string, patch: Partial<ParsedNepalAlert>) =>
    setDrafts((prev) => prev.map((d) => (d.id === id ? { ...d, ...patch } : d)))

  async function handleDismiss(id: string) {
    setDrafts((prev) => prev.filter((d) => d.id !== id))
    const p = getNativeNotifyPlugin()
    if (p && !id.startsWith('manual_')) { try { await p.dismissAlert({ id }) } catch {} }
  }

  async function handleApprove(draft: ParsedNepalAlert) {
    setSavingId(draft.id)
    try { if (await onApproveDraft(draft)) await handleDismiss(draft.id) } finally { setSavingId(null) }
  }

  return (
    <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 shadow-sm space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className={`p-1.5 rounded-lg shrink-0 ${enabled ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600' : 'bg-sky-50 dark:bg-sky-950/60 text-sky-600'}`}>
            <BellRing className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">0-Tap Payment Alert Capture</h2>
              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full border bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700">
                {nativeOk ? (enabled ? 'Listening On-Device' : granted ? 'Paused' : 'Setup Required') : 'SMS Parser · Auto on Android v1.3'}
              </span>
              {drafts.length > 0 && <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300">{drafts.length} pending</span>}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">Catches eSewa, Khalti, Fonepay &amp; bank debit alerts locally; OTPs &amp; account numbers auto-masked.</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {nativeOk && !granted && (
            <button type="button" onClick={handleGrant} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold">
              <Settings2 className="w-3.5 h-3.5" /> Grant Access
            </button>
          )}
          {nativeOk && granted && (
            <button type="button" disabled={toggling} onClick={handleToggle} className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold ${enabled ? 'bg-emerald-600 hover:bg-emerald-700 text-white' : 'bg-slate-900 dark:bg-slate-700 text-white'}`}>
              <ShieldCheck className="w-3.5 h-3.5" /> {enabled ? 'Auto-Capture ON' : 'Enable Auto-Capture'}
            </button>
          )}
          <button type="button" onClick={() => setShowPaste((v) => !v)} className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800">
            <ClipboardPaste className="w-3.5 h-3.5" /> {showPaste ? 'Close' : 'Paste Alert SMS'}
          </button>
        </div>
      </div>

      {showPaste && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-3 space-y-2">
          <textarea rows={2} value={pasteText} onChange={(e) => setPasteText(e.target.value)} placeholder="Paste any eSewa / Khalti / Fonepay / Bank debit SMS here..." className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-slate-100" />
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-slate-500 dark:text-slate-400">Parsed 100% locally - zero AI tokens used.</span>
            <button type="button" onClick={handleParseSms} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold">
              <Sparkles className="w-3.5 h-3.5" /> Parse Draft
            </button>
          </div>
        </div>
      )}

      {drafts.length > 0 && (
        <div className="space-y-2.5">
          {drafts.map((d) => {
            const bs = formatBsShort(d.purchaseDate)
            const busy = savingId === d.id
            return (
              <div key={d.id} className="rounded-xl border border-indigo-200/80 dark:border-indigo-900/70 bg-indigo-50/40 dark:bg-indigo-950/20 p-3 space-y-2">
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <div className="flex items-center gap-1.5">
                    <span className="font-bold px-2 py-0.5 rounded bg-indigo-100 dark:bg-indigo-950 text-indigo-800 dark:text-indigo-200">{d.sourceLabel}</span>
                    <span className="text-slate-500 dark:text-slate-400">{bs ? `${bs} (${d.purchaseDate})` : d.purchaseDate}</span>
                  </div>
                  <button type="button" onClick={() => handleDismiss(d.id)} className="p-1 text-slate-400 hover:text-rose-600"><X className="w-3.5 h-3.5" /></button>
                </div>
                {d.rawSnippet && <p className="text-[11px] text-slate-600 dark:text-slate-400 line-clamp-2 italic">&ldquo;{d.rawSnippet}&rdquo;</p>}
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                  <input type="text" value={d.merchantName} onChange={(e) => updateDraft(d.id, { merchantName: e.target.value })} className="sm:col-span-4 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-medium" />
                  <input type="number" min={0} step="0.01" value={d.amount} onChange={(e) => updateDraft(d.id, { amount: Number(e.target.value) || 0 })} className="sm:col-span-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-bold text-right" />
                  <select value={d.category} onChange={(e) => updateDraft(d.id, { category: e.target.value as ExpenseCategory })} className="sm:col-span-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5 text-xs">
                    {EXPENSE_CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
                  </select>
                  <select value={d.paymentMethod} onChange={(e) => updateDraft(d.id, { paymentMethod: e.target.value as PaymentMethod })} className="sm:col-span-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5 text-xs">
                    {PAYMENT_METHODS.map((pm) => <option key={pm.value} value={pm.value}>{pm.label}</option>)}
                  </select>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 overflow-hidden text-[11px] font-semibold">
                    <button type="button" onClick={() => updateDraft(d.id, { vaultSpace: 'personal' })} className={`px-2.5 py-1 ${d.vaultSpace === 'personal' ? 'bg-slate-900 text-white dark:bg-emerald-600' : 'bg-white dark:bg-slate-900 text-slate-600'}`}>Personal</button>
                    <button type="button" onClick={() => updateDraft(d.id, { vaultSpace: 'business' })} className={`px-2.5 py-1 ${d.vaultSpace === 'business' ? 'bg-slate-900 text-white dark:bg-indigo-600' : 'bg-white dark:bg-slate-900 text-slate-600'}`}>Business</button>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button type="button" disabled={busy} onClick={() => handleDismiss(d.id)} className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300"><Trash2 className="w-3.5 h-3.5" /> Ignore</button>
                    <button type="button" disabled={busy || !(d.amount > 0)} onClick={() => handleApprove(d)} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold disabled:opacity-50">
                      {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />} Approve ({d.currency} {Math.round(d.amount).toLocaleString()})
                    </button>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </section>
  )
}

