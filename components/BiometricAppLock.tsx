'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Capacitor } from '@capacitor/core'
import { NativeBiometric, BiometryType } from '@capgo/capacitor-native-biometric'
import { Fingerprint, Lock, ShieldCheck, KeyRound } from 'lucide-react'

const LOCK_PREF_KEY = 'rv_biometric_lock'
const AUTH_BACKUP_KEY = 'rv_auth_backup'
const BACKGROUND_GRACE_MS = 30_000 // 30s grace period for Camera/Gallery switches

function setHtmlLockClass(locked: boolean) {
  if (typeof document === 'undefined') return
  if (locked) {
    document.documentElement.classList.add('rv-locked')
  } else {
    document.documentElement.classList.remove('rv-locked')
  }
}

export function BiometricGate({ children }: { children: React.ReactNode }) {
  const [locked, setLocked] = useState(false)
  const [verifying, setVerifying] = useState(false)
  const [canUsePin, setCanUsePin] = useState(false)
  const [authError, setAuthError] = useState('')
  const promptingRef = useRef(false)
  const backgroundedAtRef = useRef<number | null>(null)

  const triggerUnlock = useCallback(async (useDevicePin = false) => {
    if (promptingRef.current) return
    promptingRef.current = true
    setVerifying(true)
    setAuthError('')

    try {
      if (useDevicePin) {
        await NativeBiometric.verifyIdentity({
          title: 'Unlock ReceiptVault',
          subtitle: 'Enter your device PIN, pattern, or password',
          allowedBiometryTypes: [BiometryType.DEVICE_CREDENTIAL],
        })
      } else {
        await NativeBiometric.verifyIdentity({
          title: 'Unlock ReceiptVault',
          subtitle: 'Verify your identity to access your vault',
          description: 'Touch the fingerprint sensor or use face unlock',
          negativeButtonText: 'Cancel',
          maxAttempts: 5,
        })
      }

      setLocked(false)
      setHtmlLockClass(false)
    } catch {
      setAuthError('Authentication canceled or not recognized. Tap below to try again.')
    } finally {
      promptingRef.current = false
      setVerifying(false)
    }
  }, [])

  useEffect(() => {
    let active = true

    async function initGate() {
      if (!Capacitor.isNativePlatform()) {
        setHtmlLockClass(false)
        return
      }

      const hasSession = Boolean(window.localStorage.getItem(AUTH_BACKUP_KEY))
      if (!hasSession) {
        setHtmlLockClass(false)
        return
      }

      const pref = window.localStorage.getItem(LOCK_PREF_KEY)
      if (pref === '0') {
        setHtmlLockClass(false)
        return
      }

      try {
        const avail = await NativeBiometric.isAvailable({ useFallback: true })
        if (!active) return

        setCanUsePin(Boolean(avail.deviceIsSecure))

        if (!avail.isAvailable) {
          setHtmlLockClass(false)
          return
        }

        // Enable by default on Android devices with enrolled biometrics unless user turned it off
        if (pref !== '1') {
          window.localStorage.setItem(LOCK_PREF_KEY, '1')
        }

        setLocked(true)
        setHtmlLockClass(true)
        await triggerUnlock(false)
      } catch {
        if (active) setHtmlLockClass(false)
      }
    }

    void initGate()

    const handleVisibility = () => {
      if (!Capacitor.isNativePlatform()) return
      if (window.localStorage.getItem(LOCK_PREF_KEY) !== '1') return
      if (!window.localStorage.getItem(AUTH_BACKUP_KEY)) return

      if (document.visibilityState === 'hidden') {
        backgroundedAtRef.current = Date.now()
      } else if (document.visibilityState === 'visible' && backgroundedAtRef.current) {
        const elapsed = Date.now() - backgroundedAtRef.current
        backgroundedAtRef.current = null
        if (elapsed >= BACKGROUND_GRACE_MS) {
          setLocked(true)
          setHtmlLockClass(true)
          void triggerUnlock(false)
        }
      }
    }

    document.addEventListener('visibilitychange', handleVisibility)
    return () => {
      active = false
      document.removeEventListener('visibilitychange', handleVisibility)
    }
  }, [triggerUnlock])

  return (
    <>
      <div data-rv-app-content>{children}</div>

      <div
        data-rv-lock-screen
        className={`fixed inset-0 z-[100] bg-slate-950 text-white flex flex-col items-center justify-between px-6 py-12 transition-opacity duration-150 ${
          locked ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none hidden'
        }`}
      >
        <div className="flex flex-col items-center text-center mt-10 space-y-4 max-w-xs">
          <div className="w-16 h-16 rounded-2xl bg-emerald-500/15 border border-emerald-400/30 flex items-center justify-center shadow-lg">
            <ShieldCheck className="w-9 h-9 text-emerald-400" />
          </div>
          <div className="space-y-1">
            <h1 className="text-xl font-bold tracking-tight">ReceiptVault Locked</h1>
            <p className="text-xs text-slate-400">
              Verify your fingerprint or screen lock to view your receipts &amp; warranties.
            </p>
          </div>
        </div>

        <div className="w-full max-w-xs space-y-3">
          {authError && (
            <p className="text-xs text-amber-300 bg-amber-950/60 border border-amber-800/60 rounded-lg px-3 py-2 text-center">
              {authError}
            </p>
          )}

          <button
            type="button"
            disabled={verifying}
            onClick={() => void triggerUnlock(false)}
            className="w-full py-3.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 active:bg-emerald-700 disabled:opacity-60 font-semibold text-sm flex items-center justify-center gap-2.5 shadow-lg transition"
          >
            <Fingerprint className="w-5 h-5" />
            <span>{verifying ? 'Verifying...' : 'Unlock with Fingerprint'}</span>
          </button>

          {canUsePin && (
            <button
              type="button"
              disabled={verifying}
              onClick={() => void triggerUnlock(true)}
              className="w-full py-2.5 px-4 rounded-xl bg-slate-800/90 hover:bg-slate-800 border border-slate-700 text-slate-200 font-medium text-xs flex items-center justify-center gap-2 transition"
            >
              <KeyRound className="w-4 h-4 text-slate-400" />
              <span>Use Device PIN / Pattern</span>
            </button>
          )}
        </div>

        <p className="text-[11px] text-slate-500 flex items-center gap-1.5">
          <Lock className="w-3 h-3" />
          <span>Protected by Android Biometric Security</span>
        </p>
      </div>
    </>
  )
}

export function BiometricLockToggle() {
  const [supported, setSupported] = useState(false)
  const [enabled, setEnabled] = useState(false)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return
    NativeBiometric.isAvailable({ useFallback: true })
      .then((res) => {
        if (res.isAvailable) {
          setSupported(true)
          setEnabled(window.localStorage.getItem(LOCK_PREF_KEY) !== '0')
        }
      })
      .catch(() => {})
  }, [])

  if (!supported) return null

  async function handleToggle() {
    if (busy) return
    setBusy(true)
    const nextEnabled = !enabled
    try {
      await NativeBiometric.verifyIdentity({
        title: nextEnabled ? 'Enable Fingerprint Lock' : 'Disable Fingerprint Lock',
        subtitle: nextEnabled
          ? 'Confirm your fingerprint to lock ReceiptVault on launch'
          : 'Confirm your fingerprint to turn off app lock',
        negativeButtonText: 'Cancel',
      })
      window.localStorage.setItem(LOCK_PREF_KEY, nextEnabled ? '1' : '0')
      setEnabled(nextEnabled)
    } catch {
      // User canceled verification; keep existing state
    } finally {
      setBusy(false)
    }
  }

  return (
    <button
      type="button"
      onClick={() => void handleToggle()}
      disabled={busy}
      title={enabled ? 'Fingerprint App Lock is ON' : 'Fingerprint App Lock is OFF'}
      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition ${
        enabled
          ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
          : 'bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200'
      }`}
    >
      <Fingerprint className="w-3.5 h-3.5" />
      <span>{enabled ? 'Lock On' : 'Lock Off'}</span>
    </button>
  )
}