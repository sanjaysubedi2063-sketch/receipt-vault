'use client'

import { useEffect, useState } from 'react'
import { Download, Smartphone, Monitor, X, CheckCircle2 } from 'lucide-react'

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

const DEFAULT_APK_URL =
  process.env.NEXT_PUBLIC_APK_DOWNLOAD_URL ||
  'https://github.com/sanjaysubedi2063-sketch/receipt-vault/releases/latest/download/ReceiptVault.apk'

export function DownloadAppButton({
  variant = 'secondary',
}: {
  variant?: 'primary' | 'secondary' | 'compact'
}) {
  const [isInstalled, setIsInstalled] = useState(false)
  const [open, setOpen] = useState(false)
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null)

  useEffect(() => {
    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true ||
      document.referrer.startsWith('android-app://')

    if (standalone) {
      setIsInstalled(true)
      return
    }

    const handler = (e: Event) => {
      e.preventDefault()
      setDeferredPrompt(e as BeforeInstallPromptEvent)
    }
    window.addEventListener('beforeinstallprompt', handler)
    return () => window.removeEventListener('beforeinstallprompt', handler)
  }, [])

  if (isInstalled) return null

  async function handleBrowserInstall() {
    if (!deferredPrompt) return
    await deferredPrompt.prompt()
    const choice = await deferredPrompt.userChoice
    if (choice.outcome === 'accepted') {
      setDeferredPrompt(null)
      setOpen(false)
      setIsInstalled(true)
    }
  }

  const buttonClass =
    variant === 'primary'
      ? 'inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 transition shadow-sm'
      : variant === 'compact'
        ? 'inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-800 text-xs font-medium hover:bg-emerald-100 transition'
        : 'inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-800 text-sm font-semibold hover:bg-slate-50 transition'

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={buttonClass}>
        <Download className="w-4 h-4" />
        <span>{variant === 'compact' ? 'Get App' : 'Download App'}</span>
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-md w-full p-6 shadow-xl relative">
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close"
              className="absolute top-4 right-4 p-1.5 text-slate-400 hover:text-slate-700 rounded-lg"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-3 mb-4">
              <div className="w-11 h-11 rounded-xl bg-emerald-600 text-white flex items-center justify-center font-bold text-lg">
                ✓
              </div>
              <div>
                <h3 className="text-lg font-bold text-slate-900">Get ReceiptVault App</h3>
                <p className="text-xs text-slate-500">
                  Syncs live with your web account at vault.sanjaysubedi.com.np
                </p>
              </div>
            </div>

            <div className="space-y-3">
              <a
                href={DEFAULT_APK_URL}
                className="flex items-center justify-between w-full p-3.5 rounded-xl bg-emerald-600 text-white hover:bg-emerald-700 transition"
              >
                <div className="flex items-center gap-3">
                  <Smartphone className="w-5 h-5 shrink-0" />
                  <div className="text-left">
                    <div className="text-sm font-semibold">Download Android App (.apk)</div>
                    <div className="text-xs text-emerald-100">
                      Direct installer • Full-screen native experience
                    </div>
                  </div>
                </div>
                <Download className="w-4 h-4 shrink-0" />
              </a>

              {deferredPrompt ? (
                <button
                  type="button"
                  onClick={handleBrowserInstall}
                  className="flex items-center justify-between w-full p-3.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-900 transition"
                >
                  <div className="flex items-center gap-3">
                    <Monitor className="w-5 h-5 text-slate-700 shrink-0" />
                    <div className="text-left">
                      <div className="text-sm font-semibold">Install Desktop / Browser App</div>
                      <div className="text-xs text-slate-500">
                        Instant 1-click install on Windows, Mac, or Chrome
                      </div>
                    </div>
                  </div>
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                </button>
              ) : (
                <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 text-xs text-slate-600 space-y-1">
                  <div className="font-semibold text-slate-800">iPhone / iPad or Desktop:</div>
                  <p>
                    Open in Safari or Chrome and tap <strong>Share → Add to Home Screen</strong> (or click the install icon in your browser address bar).
                  </p>
                </div>
              )}
            </div>

            <p className="mt-4 text-[11px] text-slate-400 text-center">
              On Android, allow &ldquo;Install unknown apps&rdquo; for your browser if prompted.
            </p>
          </div>
        </div>
      )}
    </>
  )
}
