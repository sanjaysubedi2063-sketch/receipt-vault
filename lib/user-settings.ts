export interface UserVaultSettings {
  displayName: string
  businessName: string
  businessPanVat: string
  defaultWorkspace: 'personal' | 'business'
  dateFormat: 'bs_ad' | 'ad_only'
  currency: string
  defaultVatRate: number
  defaultWarrantyMonths: number
  notify30Days: boolean
  notify7Days: boolean
  notify1Day: boolean
  notifyReturnWindow: boolean
  weeklyDigest: boolean
}

export const USER_SETTINGS_KEY = 'rv_user_settings_v1'

export const DEFAULT_USER_SETTINGS: UserVaultSettings = {
  displayName: '',
  businessName: '',
  businessPanVat: '',
  defaultWorkspace: 'personal',
  dateFormat: 'bs_ad',
  currency: 'NPR',
  defaultVatRate: 13,
  defaultWarrantyMonths: 12,
  notify30Days: true,
  notify7Days: true,
  notify1Day: true,
  notifyReturnWindow: true,
  weeklyDigest: false,
}

export function loadLocalUserSettings(): UserVaultSettings {
  if (typeof window === 'undefined') return DEFAULT_USER_SETTINGS
  try {
    const raw = window.localStorage.getItem(USER_SETTINGS_KEY)
    if (!raw) return DEFAULT_USER_SETTINGS
    return { ...DEFAULT_USER_SETTINGS, ...JSON.parse(raw) }
  } catch {
    return DEFAULT_USER_SETTINGS
  }
}

export function saveLocalUserSettings(settings: UserVaultSettings): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(USER_SETTINGS_KEY, JSON.stringify(settings))
  } catch {
    // Ignore storage quota errors
  }
}