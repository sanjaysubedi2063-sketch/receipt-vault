'use client'

import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { usePathname } from 'next/navigation'
import { Capacitor, registerPlugin } from '@capacitor/core'
import { Fingerprint, Lock, ShieldCheck, KeyRound } from 'lucide-react'

const LOCK_PREF_KEY = 'rv_biometric_lock'
const LOCK_TIMEOUT_KEY = 'rv_biometric_timeout'
const AUTH_BACKUP_KEY = 'rv_auth_backup'
const DEFAULT_BACKGROUND_GRACE_MS = 30_000

export const AUTO_LOCK_OPTIONS = [
  { label: 'Immediately', value: 0, description: 'Lock as soon as you switch away from the app' },
  { label: '30 seconds', value: 30_000, description: 'Allows brief switches to Camera or Gallery' },
  { label: '1 minute', value: 60_000, description: 'Lock after 1 minute in the background' },
  { label: '5 minutes', value: 300_000, description: 'Lock after 5 minutes of inactivity' },
  { label: 'Launch only', value: -1, description: 'Only require unlock when opening the app fresh' },
] as const

interface ReceiptVaultLockPlugin {
  isAvailable(): Promise<{
    isAvailable: boolean
    hasBiometric: boolean
    deviceIsSecure: boolean
  }>
  authenticate(options?: {
    title?: string
    subtitle?: string
    description?: string
    negativeButtonText?: string
    pinOnly?: boolean
  }): Promise<void>
}

const ReceiptVaultLock = registerPlugin<ReceiptVaultLockPlugin>('ReceiptVaultLock')

function hasNativeLockPlugin(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.isPluginAvailable('ReceiptVaultLock')
}

function readStoredTimeoutMs(): number {
  if (typeof window === 'undefined') return DEFAULT_BACKGROUND_GRACE_MS
  const raw = window.localStorage.getItem(LOCK_TIMEOUT_KEY)
  if (raw === null) return DEFAULT_BACKGROUND_GRACE_MS
  const parsed = Number(raw)
  return Number.isFinite(parsed) ? parsed : DEFAULT_BACKGROUND_GRACE_MS
}

interface BiometricContextValue {
  supported: boolean
  hasBiometric: boolean
  canUsePin: boolean
  enabled: boolean
  busy: boolean
  autoLockMs: number
  setAutoLockMs: (ms: number) => void
  toggleLock: () => Promise<void>
  lockNow: () => void
}

const BiometricContext = createContext<BiometricContextValue>({
  supported: false,
  hasBiometric: false,
  canUsePin: false,
  enabled: false,
  busy: false,
  autoLockMs: DEFAULT_BACKGROUND_GRACE_MS,
  setAutoLockMs: () => {},
  toggleLock: async () => {},
  lockNow: () => {},
})

export function useBiometricLock() {
  return useContext(BiometricContext)
}

function setHtmlLockClass(locked: boolean) {
  if (typeof document === 'undefined') return
  if (locked) {
    document.documentElement.classList.add('rv-locked')
  } else {
    document.documentElement.classList.remove('rv-locked')
  }
}

export function BiometricGate({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const [locked, setLocked] = useState(false)
  const [verifying, setVerifying] = useState(false)
  const [supported, setSupported] = useState(false)
  const [hasBiometric, setHasBiometric] = useState(false)
  const [enabled, setEnabled] = useState(false)
  const [canUsePin, setCanUsePin] = useState(true)
  const [autoLockMs, setAutoLockMsState] = useState<number>(DEFAULT_BACKGROUND_GRACE_MS)
  const [authError, setAuthError] = useState('')
  const [toggling, setToggling] = useState(false)

  const promptingRef = useRef(false)
  const unlockedThisLaunchRef = useRef(false)
  const lastUnlockedAtRef = useRef<number>(0)
  const prevPathnameRef = useRef<string | null>(null)
  const backgroundedAtRef = useRef<number | null>(null)

  const triggerUnlock = useCallback(async (pinOnlyMode = false) => {
    if (!hasNativeLockPlugin()) {
      setLocked(false)
      setHtmlLockClass(false)
      return
    }
    if (promptingRef.current) return
    promptingRef.current = true
    setVerifying(true)
    setAuthError('')

    try {
      await ReceiptVaultLock.authenticate({
        title: 'Unlock ReceiptVault',
        subtitle: pinOnlyMode
          ? 'Enter your device PIN, pattern, or password'
          : 'Scan your fingerprint or use screen lock',
        pinOnly: pinOnlyMode,
      })

      unlockedThisLaunchRef.current = true
      lastUnlockedAtRef.current = Date.now()
      setLocked(false)
      setHtmlLockClass(false)
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Verification canceled'
      if (msg.toLowerCase().includes('already in progress')) {
        return
      }
      if (msg.toLowerCase().includes('not implemented')) {
        setSupported(false)
        setLocked(false)
        setHtmlLockClass(false)
      } else {
        setAuthError(msg)
      }
    } finally {
      promptingRef.current = false
      setVerifying(false)
    }
  }, [])

  // Step 1: Check native plugin & device biometric/PIN availability on mount
  useEffect(() => {
    let active = true
    setAutoLockMsState(readStoredTimeoutMs())

    async function checkAvailability() {
      if (!hasNativeLockPlugin()) {
        setSupported(false)
        setLocked(false)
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
        setEnabled(false)
        setHtmlLockClass(false)
        return
      }

      setLocked(true)
      setHtmlLockClass(true)

      try {
        const avail = await ReceiptVaultLock.isAvailable()
        if (!active) return

        setHasBiometric(Boolean(avail.hasBiometric))
        setCanUsePin(Boolean(avail.deviceIsSecure || avail.isAvailable))

        if (avail.isAvailable) {
          setSupported(true)
          setEnabled(true)
          if (pref !== '1') {
            window.localStorage.setItem(LOCK_PREF_KEY, '1')
          }
        } else if (pref === '1') {
          setSupported(true)
          setEnabled(true)
        } else {
          setLocked(false)
          setHtmlLockClass(false)
        }
      } catch {
        if (!active) return
        if (pref === '1') {
          setSupported(true)
          setEnabled(true)
          setLocked(true)
          setHtmlLockClass(true)
          setAuthError('Biometric check temporarily unavailable. Tap below to retry.')
        } else {
          setSupported(false)
          setLocked(false)
          setHtmlLockClass(false)
        }
      }
    }

    void checkAvailability()
    return () => {
      active = false
    }
  }, [])

  // Step 2: Prompt on cold launch once route settles on /dashboard (skip right after /login)
  useEffect(() => {
    const prevPath = prevPathnameRef.current
    prevPathnameRef.current = pathname

    if (!hasNativeLockPlugin()) {
      setLocked(false)
      setHtmlLockClass(false)
      return
    }

    if (pathname === '/' || pathname === '/login') {
      setLocked(false)
      setHtmlLockClass(false)
      return
    }

    if (prevPath === '/login') {
      unlockedThisLaunchRef.current = true
      lastUnlockedAtRef.current = Date.now()
      setLocked(false)
      setHtmlLockClass(false)
      return
    }

    if (unlockedThisLaunchRef.current) return

    const hasSession = Boolean(window.localStorage.getItem(AUTH_BACKUP_KEY))
    const pref = window.localStorage.getItem(LOCK_PREF_KEY)
    if (!hasSession || pref === '0') return

    setLocked(true)
    setHtmlLockClass(true)

    const timer = window.setTimeout(() => {
      if (!unlockedThisLaunchRef.current && !promptingRef.current) {
        void triggerUnlock(false)
      }
    }, 750)

    return () => window.clearTimeout(timer)
  }, [pathname, triggerUnlock])

  // Step 3: Re-lock according to user's configured background grace period
  useEffect(() => {
    const handleVisibility = () => {
      if (!hasNativeLockPlugin()) return
      if (promptingRef.current) return
      if (window.localStorage.getItem(LOCK_PREF_KEY) !== '1') return
      if (!window.localStorage.getItem(AUTH_BACKUP_KEY)) return

      const graceMs = readStoredTimeoutMs()
      if (graceMs < 0) return

      if (document.visibilityState === 'hidden') {
        backgroundedAtRef.current = Date.now()
        if (graceMs === 0) {
          unlockedThisLaunchRef.current = false
          setLocked(true)
          setHtmlLockClass(true)
        }
      } else if (document.visibilityState === 'visible' && backgroundedAtRef.current) {
        const elapsed = Date.now() - backgroundedAtRef.current
        backgroundedAtRef.current = null
        if (Date.now() - lastUnlockedAtRef.current < 1500) return

        if (elapsed >= graceMs) {
          unlockedThisLaunchRef.current = false
          setLocked(true)
          setHtmlLockClass(true)
          window.setTimeout(() => {
            void triggerUnlock(false)
          }, 250)
        }
      }
    }

    document.addEventListener('visibilitychange', handleVisibility)
    return () => document.removeEventListener('visibilitychange', handleVisibility)
  }, [triggerUnlock])

  const setAutoLockMs = useCallback((ms: number) => {
    setAutoLockMsState(ms)
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(LOCK_TIMEOUT_KEY, String(ms))
    }
  }, [])

  const toggleLock = useCallback(async () => {
    if (!hasNativeLockPlugin() || toggling || promptingRef.current) return
    setToggling(true)
    promptingRef.current = true
    const nextEnabled = !enabled

    try {
      await ReceiptVaultLock.authenticate({
        title: nextEnabled ? 'Enable Fingerprint Lock' : 'Disable Fingerprint Lock',
        subtitle: nextEnabled
          ? 'Confirm your fingerprint or PIN to lock ReceiptVault on launch'
          : 'Confirm your fingerprint or PIN to turn off app lock',
      })
      lastUnlockedAtRef.current = Date.now()
      window.localStorage.setItem(LOCK_PREF_KEY, nextEnabled ? '1' : '0')
      setEnabled(nextEnabled)
    } catch {
      // User canceled verification; keep existing state
    } finally {
      promptingRef.current = false
      setToggling(false)
    }
  }, [enabled, toggling])

  const lockNow = useCallback(() => {
    if (!hasNativeLockPlugin()) return
    unlockedThisLaunchRef.current = false
    setLocked(true)
    setHtmlLockClass(true)
    window.setTimeout(() => {
      void triggerUnlock(false)
    }, 200)
  }, [triggerUnlock])

  return (
    <BiometricContext.Provider
      value={{
        supported,
        hasBiometric,
        canUsePin,
        enabled,
        busy: toggling,
        autoLockMs,
        setAutoLockMs,
        toggleLock,
        lockNow,
      }}
    >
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
            <span>{verifying ? 'Waiting for Fingerprint...' : 'Unlock with Fingerprint'}</span>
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
    </BiometricContext.Provider>
  )
}

export function BiometricLockToggle() {
  const { supported, enabled, busy, toggleLock } = useContext(BiometricContext)
  if (!supported) return null

  return (
    <button
      type="button"
      onClick={() => void toggleLock()}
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