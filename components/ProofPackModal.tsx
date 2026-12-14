'use client'

import { useEffect, useState } from 'react'
import {
  Copy,
  Download,
  Loader2,
  PhoneCall,
  Printer,
  ShieldCheck,
  Tag,
  X,
} from 'lucide-react'
import {
  buildProofSummaryText,
  exportProofPng,
  getWarrantyDaysLeft,
  renderProofCard,
  type ProofPackInput,
  type ProofPackMode,
} from '@/lib/proof-pack'

interface ProofPackModalProps {
  item: ProofPackInput | null
  onClose: () => void
  loadReceiptBlob: (filePath: string) => Promise<Blob | null>
  onToast: (msg: string) => void
}

function servicePhoneKey(merchant: string) {
  return `rv_service_phone_${merchant.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`
}

export default function ProofPackModal({
  item,
  onClose,
  loadReceiptBlob,
  onToast,
}: ProofPackModalProps) {
  const [mode, setMode] = useState<ProofPackMode>('claim')
  const [servicePhone, setServicePhone] = useState('')
  const [redactTopPct, setRedactTopPct] = useState(26)
  const [redactBottomPct, setRedactBottomPct] = useState(12)
  const [hidePriceInResale, setHidePriceInResale] = useState(false)
  const [hideSellerInResale, setHideSellerInResale] = useState(false)

  const [receiptBlob, setReceiptBlob] = useState<Blob | null>(null)
  const [loadingReceipt, setLoadingReceipt] = useState(false)
  const [previewUrl, setPreviewUrl] = useState<string>('')
  const [cardBlob, setCardBlob] = useState<Blob | null>(null)
  const [rendering, setRendering] = useState(false)
  const [exporting, setExporting] = useState(false)

  useEffect(() => {
    if (!item) return
    const daysLeft = getWarrantyDaysLeft(item.warrantyExpiresAt)
    setMode(item.warrantyMonths > 0 && daysLeft >= -30 ? 'claim' : 'resale')
    try {
      setServicePhone(localStorage.getItem(servicePhoneKey(item.merchantName)) || '')
    } catch {
      setServicePhone('')
    }

    let cancelled = false
    setReceiptBlob(null)
    if (!item.filePath) {
      setLoadingReceipt(false)
      return
    }
    setLoadingReceipt(true)
    loadReceiptBlob(item.filePath)
      .then((blob) => {
        if (!cancelled) setReceiptBlob(blob)
      })
      .catch(() => {
        if (!cancelled) setReceiptBlob(null)
      })
      .finally(() => {
        if (!cancelled) setLoadingReceipt(false)
      })

    return () => {
      cancelled = true
    }
  }, [item, loadReceiptBlob])

  useEffect(() => {
    if (!item || loadingReceipt) return
    let cancelled = false
    setRendering(true)
    renderProofCard(item, receiptBlob, {
      mode,
      servicePhone,
      redactTopPct,
      redactBottomPct,
      hidePriceInResale,
      hideSellerInResale,
    })
      .then(({ dataUrl, blob }) => {
        if (!cancelled) {
          setPreviewUrl(dataUrl)
          setCardBlob(blob)
        }
      })
      .catch(() => {
        if (!cancelled) {
          setPreviewUrl('')
          setCardBlob(null)
        }
      })
      .finally(() => {
        if (!cancelled) setRendering(false)
      })

    return () => {
      cancelled = true
    }
  }, [
    item,
    loadingReceipt,
    receiptBlob,
    mode,
    servicePhone,
    redactTopPct,
    redactBottomPct,
    hidePriceInResale,
    hideSellerInResale,
  ])

  if (!item) return null

  const cleanSlug = (item.itemName || 'item')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 32)
  const filename = `ReceiptVault-${mode === 'claim' ? 'ClaimPack' : 'ResaleProof'}-${cleanSlug}.png`

  function handlePhoneChange(val: string) {
    setServicePhone(val)
    if (!item) return
    try {
      localStorage.setItem(servicePhoneKey(item.merchantName), val)
    } catch {
      // ignore storage errors
    }
  }

  async function handleExportPng() {
    if (!cardBlob) return
    setExporting(true)
    try {
      const msg = await exportProofPng(cardBlob, filename)
      onToast(msg)
    } catch (err: unknown) {
      onToast(err instanceof Error ? err.message : 'Export failed')
    } finally {
      setExporting(false)
    }
  }

  async function handleCopyText() {
    if (!item) return
    const text = buildProofSummaryText(item, {
      mode,
      servicePhone,
      redactTopPct,
      redactBottomPct,
      hidePriceInResale,
      hideSellerInResale,
    })
    try {
      await navigator.clipboard.writeText(text)
      onToast(mode === 'claim' ? 'Warranty claim text copied!' : 'Resale proof caption copied!')
    } catch {
      onToast('Clipboard permission blocked.')
    }
  }

  function handlePrintPdf() {
    if (!previewUrl || !item) return
    const win = window.open('', '_blank', 'width=900,height=1100')
    if (!win) {
      onToast('Popup blocked — use Download PNG instead.')
      return
    }
    win.document.write(
      `<!doctype html><html><head><title>${filename}</title><style>@page{margin:10mm;}body{margin:0;display:flex;justify-content:center;background:#fff;}img{max-width:100%;max-height:96vh;object-fit:contain;}</style></head><body><img src="${previewUrl}" onload="setTimeout(()=>{window.print();},200)"/></body></html>`
    )
    win.document.close()
  }

  const dialable = servicePhone.replace(/[^+\d]/g, '')

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
          <div className="min-w-0">
            <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100 truncate">
              Proof Pack &amp; Resale Card — {item.itemName}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              1-tap service claim bundle or privacy-redacted listing card
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 sm:p-5 grid grid-cols-1 lg:grid-cols-12 gap-5 max-h-[82vh] overflow-y-auto">
          {/* Controls */}
          <div className="lg:col-span-5 space-y-4">
            <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
              <button
                type="button"
                onClick={() => setMode('claim')}
                className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-semibold transition ${
                  mode === 'claim'
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                Warranty Claim
              </button>
              <button
                type="button"
                onClick={() => setMode('resale')}
                className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-semibold transition ${
                  mode === 'resale'
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Tag className="w-3.5 h-3.5" />
                Resale Proof
              </button>
            </div>

            {mode === 'claim' ? (
              <div className="space-y-3 rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 bg-slate-50/70 dark:bg-slate-800/40">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Service Center / Seller Phone (saved per seller)
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="tel"
                      value={servicePhone}
                      onChange={(e) => handlePhoneChange(e.target.value)}
                      placeholder="e.g. 01-5970000 or 98XXXXXXXX"
                      className="flex-1 min-w-0 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100"
                    />
                    {dialable.length >= 6 && (
                      <a
                        href={`tel:${dialable}`}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shrink-0"
                      >
                        <PhoneCall className="w-3.5 h-3.5" />
                        Call
                      </a>
                    )}
                  </div>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                  Includes full serial number, seller PAN/VAT, invoice number, BS &amp; AD dates, and original receipt for counter or WhatsApp warranty claims.
                </p>
              </div>
            ) : (
              <div className="space-y-3 rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 bg-slate-50/70 dark:bg-slate-800/40">
                <div>
                  <div className="flex justify-between text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    <span>Redact Top of Bill (Name / Address / Phone)</span>
                    <span>{redactTopPct}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={55}
                    value={redactTopPct}
                    onChange={(e) => setRedactTopPct(Number(e.target.value))}
                    className="w-full accent-indigo-600"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    <span>Redact Bottom of Bill (Signature / Footer)</span>
                    <span>{redactBottomPct}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={45}
                    value={redactBottomPct}
                    onChange={(e) => setRedactBottomPct(Number(e.target.value))}
                    className="w-full accent-indigo-600"
                  />
                </div>
                <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={hidePriceInResale}
                    onChange={(e) => setHidePriceInResale(e.target.checked)}
                    className="rounded border-slate-300 text-indigo-600"
                  />
                  Hide original purchase price on card
                </label>
                <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={hideSellerInResale}
                    onChange={(e) => setHideSellerInResale(e.target.checked)}
                    className="rounded border-slate-300 text-indigo-600"
                  />
                  Hide store / merchant name
                </label>
              </div>
            )}

            <div className="space-y-2 pt-1">
              <button
                type="button"
                onClick={handleExportPng}
                disabled={!cardBlob || exporting || rendering}
                className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white text-xs font-semibold disabled:opacity-50"
              >
                {exporting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
                Save / Share Proof Card PNG
              </button>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleCopyText}
                  className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <Copy className="w-3.5 h-3.5" />
                  Copy WhatsApp Text
                </button>
                <button
                  type="button"
                  onClick={handlePrintPdf}
                  disabled={!previewUrl}
                  className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Print / Save PDF
                </button>
              </div>
            </div>
          </div>

          {/* Live Preview */}
          <div className="lg:col-span-7 flex flex-col items-center justify-center rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-950 p-3 min-h-[360px]">
            {loadingReceipt || rendering ? (
              <div className="flex flex-col items-center gap-2 text-slate-500 dark:text-slate-400">
                <Loader2 className="w-6 h-6 animate-spin" />
                <span className="text-xs">Rendering proof card…</span>
              </div>
            ) : previewUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={previewUrl}
                alt="Generated Proof Card Preview"
                className="w-full max-w-[420px] rounded-xl shadow-md border border-slate-200 dark:border-slate-800"
              />
            ) : (
              <p className="text-xs text-slate-500">Preview unavailable.</p>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
