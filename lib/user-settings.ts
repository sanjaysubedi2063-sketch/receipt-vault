export type ThemeMode = 'system' | 'light' | 'dark'

export interface UserVaultSettings {
  displayName: string
  businessName: string
  businessPanVat: string
  defaultWorkspace: 'personal' | 'business'
  dateFormat: 'bs_ad' | 'ad_only'
  currency: string
  defaultVatRate: number
  defaultWarrantyMonths: number
  themeMode: ThemeMode
  notify30Days: boolean
  notify7Days: boolean
  notify1Day: boolean
  notifyReturnWindow: boolean
  weeklyDigest: boolean
}

export const USER_SETTINGS_KEY = 'rv_user_settings_v1'
export const THEME_PREF_KEY = 'rv_theme'

export const DEFAULT_USER_SETTINGS: UserVaultSettings = {
  displayName: '',
  businessName: '',
  businessPanVat: '',
  defaultWorkspace: 'personal',
  dateFormat: 'bs_ad',
  currency: 'NPR',
  defaultVatRate: 13,
  defaultWarrantyMonths: 12,
  themeMode: 'system',
  notify30Days: true,
  notify7Days: true,
  notify1Day: true,
  notifyReturnWindow: true,
  weeklyDigest: false,
}

export function normalizeThemeMode(val: unknown): ThemeMode {
  if (val === 'light' || val === 'dark' || val === 'system') return val
  return 'system'
}

export function resolveIsDark(mode: ThemeMode): boolean {
  if (typeof window === 'undefined') return false
  if (mode === 'dark') return true
  if (mode === 'light') return false
  return Boolean(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches)
}

export function applyThemeMode(mode: ThemeMode): boolean {
  const normalized = normalizeThemeMode(mode)
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(THEME_PREF_KEY, normalized)
    } catch {
      // Ignore storage errors
    }
  }
  const isDark = resolveIsDark(normalized)
  if (typeof document !== 'undefined') {
    document.documentElement.classList.toggle('dark', isDark)
    document.documentElement.style.colorScheme = isDark ? 'dark' : 'light'
  }
  return isDark
}

export function loadLocalUserSettings(): UserVaultSettings {
  if (typeof window === 'undefined') return DEFAULT_USER_SETTINGS
  try {
    const raw = window.localStorage.getItem(USER_SETTINGS_KEY)
    const parsed = raw ? (JSON.parse(raw) as Partial<UserVaultSettings>) : {}
    const storedTheme = window.localStorage.getItem(THEME_PREF_KEY)
    const resolvedTheme = normalizeThemeMode(storedTheme ?? parsed.themeMode)
    return {
      ...DEFAULT_USER_SETTINGS,
      ...parsed,
      themeMode: resolvedTheme,
    }
  } catch {
    return DEFAULT_USER_SETTINGS
  }
}

export function saveLocalUserSettings(settings: UserVaultSettings): void {
  if (typeof window === 'undefined') return
  try {
    const normalizedTheme = normalizeThemeMode(settings.themeMode)
    const clean: UserVaultSettings = { ...settings, themeMode: normalizedTheme }
    window.localStorage.setItem(USER_SETTINGS_KEY, JSON.stringify(clean))
    window.localStorage.setItem(THEME_PREF_KEY, normalizedTheme)
  } catch {
    // Ignore storage quota errors
  }
}