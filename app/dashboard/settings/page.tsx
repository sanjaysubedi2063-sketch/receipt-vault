'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { AUTO_LOCK_OPTIONS, useBiometricLock } from '@/components/BiometricAppLock'
import {
  applyThemeMode,
  DEFAULT_USER_SETTINGS,
  normalizeThemeMode,
  type ThemeMode,
  loadLocalUserSettings,
  saveLocalUserSettings,
  type UserVaultSettings,
} from '@/lib/user-settings'
import { clearOfflineVault, loadCachedWarranties } from '@/lib/offline-db'
import {
  ArrowLeft,
  Bell,
  Briefcase,
  Building2,
  CheckCircle2,
  Clock,
  Database,
  Download,
  Fingerprint,
  Globe,
  Loader2,
  Lock,
  LogOut,
  Save,
  ShieldCheck,
  Moon,
  Smartphone,
  Sun,
  Trash2,
  User,
} from 'lucide-react'

type SettingsCategory = 'all' | 'security' | 'profile' | 'regional' | 'notifications' | 'data'

const CATEGORIES: { id: SettingsCategory; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'all', label: 'All Settings', icon: ShieldCheck },
  { id: 'security', label: 'Security & Privacy', icon: Fingerprint },
  { id: 'profile', label: 'Profile & Business', icon: Building2 },
  { id: 'regional', label: 'Regional & Tax', icon: Globe },
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'data', label: 'Data & App', icon: Database },
]

export default function SettingsPage() {
  const router = useRouter()
  const supabase = createClient()
  const biometric = useBiometricLock()

  const [activeCategory, setActiveCategory] = useState<SettingsCategory>('all')
  const [userEmail, setUserEmail] = useState('')
  const [settings, setSettings] = useState<UserVaultSettings>(DEFAULT_USER_SETTINGS)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [toast, setToast] = useState('')
  const [cachedCount, setCachedCount] = useState<number>(0)
  const [clearingCache, setClearingCache] = useState(false)

  function showToast(msg: string) {
    setToast(msg)
    window.setTimeout(() => setToast(''), 3200)
  }

  useEffect(() => {
    let active = true
    const local = loadLocalUserSettings()
    setSettings(local)
    applyThemeMode(local.themeMode)

    async function init() {
      let currentUserId = ''
      try {
        const {
          data: { user },
        } = await supabase.auth.getUser()
        if (!active) return

        if (!user) {
          router.push('/login')
          return
        }

        currentUserId = user.id
        setUserEmail(user.email || '')
        const remote = user.user_metadata?.rv_settings as Partial<UserVaultSettings> | undefined
        if (remote && typeof remote === 'object') {
          const merged: UserVaultSettings = {
            ...local,
            ...remote,
            themeMode: normalizeThemeMode(remote.themeMode ?? local.themeMode),
          }
          setSettings(merged)
          saveLocalUserSettings(merged)
          applyThemeMode(merged.themeMode)
        }
      } catch {
        // Offline fallback uses localStorage values
      }

      try {
        if (currentUserId) {
          const cached = await loadCachedWarranties(currentUserId)
          if (active) setCachedCount(cached.length)
        }
      } catch {
        // Ignore IndexedDB error
      }

      if (active) setLoading(false)
    }

    void init()
    return () => {
      active = false
    }
  }, [router, supabase])

  async function handleSaveSettings(e?: React.FormEvent) {
    if (e) e.preventDefault()
    setSaving(true)
    saveLocalUserSettings(settings)
    applyThemeMode(settings.themeMode)

    try {
      await supabase.auth.updateUser({
        data: { rv_settings: settings },
      })
      showToast('Settings saved and synced to your account')
    } catch {
      showToast('Settings saved locally on this device')
    } finally {
      setSaving(false)
    }
  }

  async function handleClearCache() {
    setClearingCache(true)
    try {
      await clearOfflineVault()
      setCachedCount(0)
      showToast('Offline device cache cleared')
    } catch {
      showToast('Could not clear offline cache')
    } finally {
      setClearingCache(false)
    }
  }

  async function handleLogout() {
    await clearOfflineVault().catch(() => {})
    try { window.localStorage.removeItem('rv_auth_backup') } catch {}
    await supabase.auth.signOut()
    router.push('/login')
    router.refresh()
  }

  const showSection = (id: Exclude<SettingsCategory, 'all'>) =>
    activeCategory === 'all' || activeCategory === id

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100 pb-20">
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 bg-slate-900 text-white px-4 py-2.5 rounded-xl shadow-lg flex items-center gap-2 text-sm">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {/* Top Navigation Bar */}
      <header className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 py-4 sticky top-0 z-30">
        <div className="max-w-5xl mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              href="/dashboard"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-medium text-slate-700 transition"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Vault</span>
            </Link>
            <div>
              <h1 className="text-base sm:text-lg font-bold tracking-tight flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-emerald-600" />
                <span>Settings &amp; Preferences</span>
              </h1>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void handleSaveSettings()}
            disabled={saving || loading}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs sm:text-sm font-semibold shadow-sm transition"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            <span>{saving ? 'Saving...' : 'Save Changes'}</span>
          </button>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 sm:px-6 pt-6">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
          {/* Category Navigation */}
          <aside className="md:col-span-3 flex md:flex-col gap-1.5 overflow-x-auto pb-1 md:pb-0 md:sticky md:top-24">
            {CATEGORIES.map((cat) => {
              const Icon = cat.icon
              const active = activeCategory === cat.id
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setActiveCategory(cat.id)}
                  className={`shrink-0 flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-medium transition text-left ${
                    active
                      ? 'bg-slate-900 text-white shadow-sm'
                      : 'bg-white md:bg-transparent text-slate-600 border md:border-0 border-slate-200 hover:bg-white hover:text-slate-900'
                  }`}
                >
                  <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-emerald-400' : 'text-slate-400'}`} />
                  <span>{cat.label}</span>
                </button>
              )
            })}
          </aside>

          {/* Settings Cards */}
          <form onSubmit={(e) => void handleSaveSettings(e)} className="md:col-span-9 space-y-6">
            {/* 1. SECURITY & PRIVACY */}
            {showSection('security') && (
              <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                  <div>
                    <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                      <Fingerprint className="w-4 h-4 text-emerald-600" />
                      <span>Security &amp; Privacy</span>
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Control biometric app lock, auto-lock timing, and your active session.
                    </p>
                  </div>
                  {biometric.supported && (
                    <span
                      className={`px-2.5 py-1 rounded-full text-[11px] font-semibold ${
                        biometric.enabled
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : 'bg-slate-100 text-slate-600 border border-slate-200'
                      }`}
                    >
                      {biometric.enabled ? 'Protected' : 'Unlocked'}
                    </span>
                  )}
                </div>

                <div className="p-6 space-y-5">
                  {biometric.supported ? (
                    <>
                      {/* Biometric Lock Switch */}
                      <div className="flex items-start justify-between gap-4">
                        <div className="space-y-1">
                          <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                            Fingerprint &amp; Device Screen Lock
                          </div>
                          <p className="text-xs text-slate-500 leading-relaxed">
                            Require {biometric.hasBiometric ? 'fingerprint or device PIN/pattern' : 'device PIN, pattern, or password'} before displaying your receipts and warranty serial numbers.
                          </p>
                        </div>

                        <button
                          type="button"
                          role="switch"
                          aria-checked={biometric.enabled}
                          disabled={biometric.busy}
                          onClick={() => void biometric.toggleLock()}
                          className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 focus:outline-none disabled:opacity-50 ${
                            biometric.enabled ? 'bg-emerald-600' : 'bg-slate-300'
                          }`}
                        >
                          <span
                            className={`pointer-events-none inline-block h-6 w-6 transform rounded-full bg-white shadow ring-0 transition duration-200 ${
                              biometric.enabled ? 'translate-x-5' : 'translate-x-0'
                            }`}
                          />
                        </button>
                      </div>

                      {/* Auto-Lock Timer */}
                      <div className="pt-4 border-t border-slate-100 space-y-2.5">
                        <div className="flex items-center justify-between">
                          <label className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                            <Clock className="w-4 h-4 text-slate-500" />
                            <span>Auto-Lock After Leaving App</span>
                          </label>
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                          {AUTO_LOCK_OPTIONS.map((opt) => {
                            const selected = biometric.autoLockMs === opt.value
                            return (
                              <button
                                key={opt.value}
                                type="button"
                                disabled={!biometric.enabled}
                                onClick={() => {
                                  biometric.setAutoLockMs(opt.value)
                                  showToast(`Auto-lock timer set to ${opt.label}`)
                                }}
                                className={`px-3 py-2 rounded-xl border text-left transition disabled:opacity-50 ${
                                  selected
                                    ? 'bg-emerald-50 border-emerald-500 text-emerald-900'
                                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                                }`}
                              >
                                <div className="text-xs font-semibold">{opt.label}</div>
                                <div className="text-[10px] text-slate-500 line-clamp-1 mt-0.5">
                                  {opt.description}
                                </div>
                              </button>
                            )
                          })}
                        </div>
                      </div>

                      {/* Lock Now Action */}
                      {biometric.enabled && (
                        <div className="pt-4 border-t border-slate-100 flex items-center justify-between gap-4">
                          <div>
                            <div className="text-xs font-semibold text-slate-800">Test or Lock Immediately</div>
                            <div className="text-[11px] text-slate-500">
                              Lock the vault screen right now to verify your fingerprint prompt.
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => biometric.lockNow()}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition"
                          >
                            <Lock className="w-3.5 h-3.5" />
                            <span>Lock Vault Now</span>
                          </button>
                        </div>
                      )}
                    </>
                  ) : (
                    <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="space-y-1">
                        <div className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
                          <Smartphone className="w-4 h-4 text-emerald-600" />
                          <span>Android Biometric App Lock</span>
                        </div>
                        <p className="text-xs text-slate-500">
                          Native fingerprint and device PIN lock is available in the ReceiptVault Android app.
                        </p>
                      </div>
                      <a
                        href="/downloads/ReceiptVault.apk?v=1.3"
                        download="ReceiptVault.apk"
                        className="shrink-0 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Download APK</span>
                      </a>
                    </div>
                  )}

                  {/* Signed-in Session */}
                  <div className="pt-4 border-t border-slate-100 flex items-center justify-between gap-4">
                    <div>
                      <div className="text-xs font-semibold text-slate-800">Signed-in Account</div>
                      <div className="text-xs text-slate-500">{userEmail || 'Authenticated session'}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleLogout()}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 text-xs font-semibold transition"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>Sign Out</span>
                    </button>
                  </div>
                </div>
              </section>
            )}

            {/* 2. PROFILE & BUSINESS IDENTITY */}
            {showSection('profile') && (
              <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800">
                  <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                    <Building2 className="w-4 h-4 text-emerald-600" />
                    <span>Profile &amp; Business Identity</span>
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Used on exported PAN/VAT tax audit reports and warranty claim packets.
                  </p>
                </div>

                <div className="p-6 space-y-4 text-sm">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Your Full Name
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. Sanjay Subedi"
                        value={settings.displayName}
                        onChange={(e) => setSettings({ ...settings, displayName: e.target.value })}
                        className="w-full border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-sm bg-white dark:bg-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Default Workspace on Open
                      </label>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setSettings({ ...settings, defaultWorkspace: 'personal' })}
                          className={`py-2 px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition ${
                            settings.defaultWorkspace === 'personal'
                              ? 'bg-slate-900 text-white border-slate-900'
                              : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                          }`}
                        >
                          <User className="w-3.5 h-3.5" />
                          <span>Personal</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setSettings({ ...settings, defaultWorkspace: 'business' })}
                          className={`py-2 px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition ${
                            settings.defaultWorkspace === 'business'
                              ? 'bg-slate-900 text-white border-slate-900'
                              : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                          }`}
                        >
                          <Briefcase className="w-3.5 h-3.5" />
                          <span>Business</span>
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Company / Organization Name
                      </label>
                      <input
                        type="text"
                        placeholder="Optional business name"
                        value={settings.businessName}
                        onChange={(e) => setSettings({ ...settings, businessName: e.target.value })}
                        className="w-full border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-sm bg-white dark:bg-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Your Business PAN / VAT Number
                      </label>
                      <input
                        type="text"
                        placeholder="9-digit PAN/VAT number"
                        value={settings.businessPanVat}
                        onChange={(e) => setSettings({ ...settings, businessPanVat: e.target.value })}
                        className="w-full border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-sm bg-white dark:bg-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                    </div>
                  </div>
                </div>
              </section>
            )}

            {/* 3. REGIONAL & TAX DEFAULTS */}
            {showSection('regional') && (
              <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800">
                  <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                    <Globe className="w-4 h-4 text-emerald-600" />
                    <span>Regional &amp; Tax Defaults</span>
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Configure calendar format, default currency, VAT percentage, and warranty coverage.
                  </p>
                </div>

                <div className="p-6 space-y-4 text-sm">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Calendar Display Format
                      </label>
                      <select
                        value={settings.dateFormat}
                        onChange={(e) =>
                          setSettings({
                            ...settings,
                            dateFormat: e.target.value as 'bs_ad' | 'ad_only',
                          })
                        }
                        className="w-full border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-sm bg-white dark:bg-slate-800 dark:text-slate-100 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      >
                        <option value="bs_ad">Bikram Sambat (BS) + AD Dual Dates</option>
                        <option value="ad_only">Gregorian (AD) Only</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Default Currency
                      </label>
                      <select
                        value={settings.currency}
                        onChange={(e) => setSettings({ ...settings, currency: e.target.value })}
                        className="w-full border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-sm bg-white dark:bg-slate-800 dark:text-slate-100 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      >
                        <option value="NPR">NPR (Nepalese Rupee)</option>
                        <option value="USD">USD (US Dollar)</option>
                        <option value="INR">INR (Indian Rupee)</option>
                        <option value="EUR">EUR (Euro)</option>
                        <option value="GBP">GBP (British Pound)</option>
                        <option value="AUD">AUD (Australian Dollar)</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Default VAT / Tax Rate (%)
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        step="0.5"
                        value={settings.defaultVatRate}
                        onChange={(e) =>
                          setSettings({ ...settings, defaultVatRate: Number(e.target.value || 0) })
                        }
                        className="w-full border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-sm bg-white dark:bg-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Default Warranty Period (Months)
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={120}
                        value={settings.defaultWarrantyMonths}
                        onChange={(e) =>
                          setSettings({
                            ...settings,
                            defaultWarrantyMonths: Number(e.target.value || 0),
                          })
                        }
                        className="w-full border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-sm bg-white dark:bg-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                    </div>
                  </div>

                  <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-2">
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      App Appearance (Light / Dark / System)
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                      {(
                        [
                          { id: 'system', label: 'System', hint: 'Match device', icon: Smartphone },
                          { id: 'light', label: 'Light', hint: 'Bright daylight', icon: Sun },
                          { id: 'dark', label: 'Dark', hint: 'Low-glare night', icon: Moon },
                        ] as const
                      ).map((opt) => {
                        const Icon = opt.icon
                        const active = (settings.themeMode || 'system') === opt.id
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => {
                              const next: UserVaultSettings = { ...settings, themeMode: opt.id }
                              setSettings(next)
                              saveLocalUserSettings(next)
                              applyThemeMode(opt.id)
                              showToast(`Appearance set to ${opt.label}`)
                            }}
                            className={`px-3 py-2.5 rounded-xl border text-left transition ${active ? 'bg-slate-900 text-white border-slate-900 dark:bg-emerald-600 dark:border-emerald-500' : 'bg-white dark:bg-slate-800/80 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'}`}
                          >
                            <div className="flex items-center gap-1.5 text-xs font-semibold">
                              <Icon className="w-3.5 h-3.5 shrink-0" />
                              <span>{opt.label}</span>
                            </div>
                            <div className={`text-[10px] mt-0.5 ${active ? 'text-slate-200 dark:text-emerald-100' : 'text-slate-500 dark:text-slate-400'}`}>{opt.hint}</div>
                          </button>
                        )
                      })}
                    </div>
                  </div>
                </div>
              </section>
            )}

            {/* 4. NOTIFICATIONS & REMINDERS */}
            {showSection('notifications') && (
              <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800">
                  <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                    <Bell className="w-4 h-4 text-emerald-600" />
                    <span>Notifications &amp; Expiry Alerts</span>
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Choose which automated warranty and store return reminders you want to receive.
                  </p>
                </div>

                <div className="divide-y divide-slate-100 px-6">
                  {[
                    {
                      key: 'notify30Days' as const,
                      title: '30-Day Advance Warranty Notice',
                      desc: 'Get notified one month before a product warranty expires.',
                    },
                    {
                      key: 'notify7Days' as const,
                      title: '7-Day Urgent Warranty Reminder',
                      desc: 'Reminder one week prior to warranty expiration to file service claims.',
                    },
                    {
                      key: 'notify1Day' as const,
                      title: 'Final-Day Expiration Alert',
                      desc: 'Last-chance alert 24 hours before coverage ends.',
                    },
                    {
                      key: 'notifyReturnWindow' as const,
                      title: 'Store Return Window Closing',
                      desc: 'Alert 48 hours before a receipt return or exchange deadline closes.',
                    },
                    {
                      key: 'weeklyDigest' as const,
                      title: 'Weekly Vault Summary Digest',
                      desc: 'Receive a Monday recap of active warranties and recent expenses.',
                    },
                  ].map((item) => (
                    <label
                      key={item.key}
                      className="py-4 flex items-center justify-between gap-4 cursor-pointer"
                    >
                      <div>
                        <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">{item.title}</div>
                        <div className="text-xs text-slate-500">{item.desc}</div>
                      </div>
                      <input
                        type="checkbox"
                        checked={settings[item.key]}
                        onChange={(e) =>
                          setSettings({ ...settings, [item.key]: e.target.checked })
                        }
                        className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                      />
                    </label>
                  ))}
                </div>
              </section>
            )}

            {/* 5. DATA, STORAGE & ANDROID APP */}
            {showSection('data') && (
              <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800">
                  <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                    <Database className="w-4 h-4 text-emerald-600" />
                    <span>Data, Offline Storage &amp; Mobile App</span>
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Manage cached offline receipts and download the Android APK installer.
                  </p>
                </div>

                <div className="p-6 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
                    <div>
                      <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        Offline Device Vault Cache
                      </div>
                      <div className="text-xs text-slate-500">
                        {cachedCount} {cachedCount === 1 ? 'item' : 'items'} currently cached on this device for offline access.
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={clearingCache || cachedCount === 0}
                      onClick={() => void handleClearCache()}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 disabled:opacity-50 text-xs font-semibold text-slate-700 transition"
                    >
                      <Trash2 className="w-3.5 h-3.5 text-slate-500" />
                      <span>{clearingCache ? 'Clearing...' : 'Clear Local Cache'}</span>
                    </button>
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        ReceiptVault for Android (APK v1.3.0)
                      </div>
                      <div className="text-xs text-slate-500">
                        Direct installer with native fingerprint &amp; PIN lock, CA ZIP/CSV export to Downloads, and WhatsApp/eSewa Share Sheet support.
                      </div>
                    </div>
                    <a
                      href="/downloads/ReceiptVault.apk?v=1.3"
                      download="ReceiptVault.apk"
                      className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-sm transition"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Download APK</span>
                    </a>
                  </div>
                </div>
              </section>
            )}
          </form>
        </div>
      </main>
    </div>
  )
}