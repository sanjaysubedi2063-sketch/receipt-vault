'use client'

import { useEffect, useRef, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import {
  saveCachedWarranties,
  loadCachedWarranties,
  getCachedReceiptMedia,
  cacheReceiptMedia,
  getCachedMediaPaths,
  clearOfflineVault,
  enqueueOfflineUpload,
  getPendingOfflineUploads,
  removePendingOfflineUpload,
  type PendingOfflineUpload,
} from '@/lib/offline-db'
import { applyThemeMode, DEFAULT_USER_SETTINGS, loadLocalUserSettings, normalizeThemeMode, saveLocalUserSettings, type UserVaultSettings } from '@/lib/user-settings'
import { QuickExpenseModal, type QuickExpenseInput } from '@/components/QuickExpenseModal'
import {
  EXPENSE_CATEGORIES,
  PAYMENT_METHODS,
  computeBillType,
  computeIsVatClaimable,
  getBillTypeMeta,
  getCategoryMeta,
  getPaymentMethodMeta,
  normalizeCategory,
  normalizePaymentMethod,
  type BillType,
  type ExpenseCategory,
  type PaymentMethod,
} from '@/lib/expense-config'
import { PERIOD_RANGES, getPeriodRange, type PeriodFilter } from '@/lib/nepal-fiscal'
import {
  FISCAL_MONTH_OPTIONS,
  formatBsIso,
  formatBsShort,
  getBsMonthNumber,
  getNextVatFilingDeadline,
} from '@/lib/bikram-sambat'
import {
  buildCaSummaryText,
  buildExpenseLedgerCsv,
  buildVatRegisterCsv,
  detectNepalVatBracket,
  getZipProofLocation,
} from '@/lib/ca-export'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import JSZip from 'jszip'
import {
  Upload,
  ShieldCheck,
  AlertTriangle,
  Clock,
  LogOut,
  Loader2,
  Plus,
  Search,
  Eye,
  Trash2,
  X,
  Receipt,
  FileText,
  Download,
  CheckCircle2,
  Camera,
  Pencil,
  Archive,
  Calendar,
  CalendarPlus,
  FileCheck2,
  ArrowUpDown,
  Settings,
  Layers,
  Briefcase,
  User,
  RotateCcw,
  BarChart3,
  ChevronDown,
  Copy,
  Phone,
  ChevronUp,
  Share2,
  Store,
  Paperclip,
} from 'lucide-react'

type VaultSpace = 'personal' | 'business'
type SpaceFilter = 'all' | VaultSpace

interface ExtractedItem {
  item_name: string
  estimated_warranty_months: number
  return_window_days?: number
  serial_number?: string
  notes?: string
}

interface ParsedReceipt {
  merchant_name: string
  seller_pan_vat?: string
  invoice_number?: string
  purchase_date: string
  taxable_amount?: number
  vat_amount?: number
  total_amount: number
  currency: string
  category: string
  payment_method?: PaymentMethod
  bill_type?: BillType
  vault_space?: VaultSpace
  is_tax_deductible?: boolean
  items: ExtractedItem[]
}

interface QueuedFileEntry {
  file: File
  originalBytes: number
}

interface QueuedDraft {
  file: File
  previewUrl: string | null
  draft: ParsedReceipt
}

interface WarrantyRow {
  id: string
  receipt_id: string
  item_name: string
  serial_number: string | null
  warranty_months: number
  warranty_expires_at: string
  return_window_days?: number | null
  return_expires_at?: string | null
  notes?: string | null
  receipts: {
    merchant_name: string
    seller_pan_vat?: string | null
    invoice_number?: string | null
    purchase_date: string
    taxable_amount?: number | null
    vat_amount?: number | null
    total_amount: number
    currency: string
    category?: string | null
    payment_method?: PaymentMethod | null
    bill_type?: BillType | null
    notes?: string | null
    is_reimbursable?: boolean | null
    reimbursed_at?: string | null
    is_vat_claimable?: boolean | null
    vault_space?: VaultSpace | null
    is_tax_deductible: boolean
    file_path: string
  } | null
}

interface EditDraft {
  id: string
  receipt_id: string
  item_name: string
  serial_number: string
  warranty_months: number
  return_window_days: number
  notes: string
  merchant_name: string
  seller_pan_vat: string
  invoice_number: string
  purchase_date: string
  taxable_amount: number
  vat_amount: number
  total_amount: number
  currency: string
  category: string
  payment_method: PaymentMethod
  vault_space: VaultSpace
  is_tax_deductible: boolean
  is_reimbursable: boolean
}

const WARRANTY_PRESETS = [
  { label: 'Receipt Only', months: 0, returnDays: 0 },
  { label: '7d Return', months: 0, returnDays: 7 },
  { label: '1 Yr (12m)', months: 12, returnDays: 7 },
  { label: '2 Yr (24m)', months: 24, returnDays: 7 },
  { label: '5 Yr (60m)', months: 60, returnDays: 7 },
] as const

const CATEGORY_PRESETS = [
  'Electronics',
  'Appliances',
  'Education',
  'Medical',
  'Vehicle',
  'Office',
  'General',
] as const

type SortMode = 'expiring_soon' | 'newest_purchase'


function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

async function compressReceiptImage(file: File): Promise<File> {
  const compressibleTypes = ['image/jpeg', 'image/png', 'image/webp']
  if (!compressibleTypes.includes(file.type) || file.size < 350 * 1024) {
    return file
  }

  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file)
    const img = new Image()

    img.onload = () => {
      URL.revokeObjectURL(objectUrl)
      const MAX_DIM = 1600
      let { width, height } = img

      if (width > MAX_DIM || height > MAX_DIM) {
        if (width > height) {
          height = Math.round((height * MAX_DIM) / width)
          width = MAX_DIM
        } else {
          width = Math.round((width * MAX_DIM) / height)
          height = MAX_DIM
        }
      }

      const canvas = document.createElement('canvas')
      canvas.width = width
      canvas.height = height
      const ctx = canvas.getContext('2d')
      if (!ctx) {
        resolve(file)
        return
      }

      ctx.fillStyle = '#ffffff'
      ctx.fillRect(0, 0, width, height)
      ctx.drawImage(img, 0, 0, width, height)

      canvas.toBlob(
        (blob) => {
          if (!blob || blob.size >= file.size) {
            resolve(file)
            return
          }
          const baseName = file.name.replace(/\.[^/.]+$/, '')
          resolve(
            new File([blob], `${baseName}.jpg`, {
              type: 'image/jpeg',
              lastModified: Date.now(),
            })
          )
        },
        'image/jpeg',
        0.82
      )
    }

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl)
      resolve(file)
    }

    img.src = objectUrl
  })
}

export default function DashboardPage() {
  const supabase = createClient()
  const router = useRouter()
  const cameraInputRef = useRef<HTMLInputElement | null>(null)
  const multiFileInputRef = useRef<HTMLInputElement | null>(null)

  const [userId, setUserId] = useState<string | null>(null)
  const [isOffline, setIsOffline] = useState(false)
  const [pendingUploads, setPendingUploads] = useState<PendingOfflineUpload[]>([])
  const [syncingOfflineQueue, setSyncingOfflineQueue] = useState(false)
  const offlineSyncLockRef = useRef(false)
  const [userEmail, setUserEmail] = useState<string>('')
  const [warranties, setWarranties] = useState<WarrantyRow[]>([])
  const [loadingList, setLoadingList] = useState(true)

  // Space, insights toggle, search, status, sort & fiscal period filter state
  const [userSettings, setUserSettings] = useState<UserVaultSettings>(() => { const s = loadLocalUserSettings(); applyThemeMode(s.themeMode); return s })
  const appliedDefaultSpaceRef = useRef(false)
  const [spaceFilter, setSpaceFilter] = useState<SpaceFilter>('all')
  const [showInsights, setShowInsights] = useState(true)
  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<
    | 'all'
    | 'vat_invoices'
    | 'no_bill'
    | 'reimbursable'
    | 'tax'
    | 'returnable'
    | 'active'
    | 'expiring'
    | 'expired'
    | 'receipt_only'
    | 'audit_issues'
  >('all')
  const [categoryFilter, setCategoryFilter] = useState<'all' | ExpenseCategory>('all')
  const [paymentFilter, setPaymentFilter] = useState<'all' | PaymentMethod>('all')
  const [togglingReimbReceiptId, setTogglingReimbReceiptId] = useState<string | null>(null)
  const [attachingProofReceiptId, setAttachingProofReceiptId] = useState<string | null>(null)
  const attachProofInputRef = useRef<HTMLInputElement | null>(null)
  const attachProofTargetRef = useRef<WarrantyRow | null>(null)
  const [periodFilter, setPeriodFilter] = useState<PeriodFilter>('all')
  const [bsMonthFilter, setBsMonthFilter] = useState<'all' | number>('all')
  const [sortMode, setSortMode] = useState<SortMode>('expiring_soon')

  // Batch upload, compression & AI extraction queue state
  const [selectedEntries, setSelectedEntries] = useState<QueuedFileEntry[]>([])
  const [compressingFiles, setCompressingFiles] = useState(false)
  const [parsing, setParsing] = useState(false)
  const [scanProgress, setScanProgress] = useState<{ current: number; total: number } | null>(null)
  const [draftQueue, setDraftQueue] = useState<QueuedDraft[]>([])
  const [saving, setSaving] = useState(false)
  const [duplicateWarning, setDuplicateWarning] = useState<string | null>(null)
  const [errorMsg, setErrorMsg] = useState('')
  const [toastMsg, setToastMsg] = useState('')

  // Saved receipt preview modal state
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [previewIsPdf, setPreviewIsPdf] = useState(false)
  const [previewTitle, setPreviewTitle] = useState('')
  const [loadingPreview, setLoadingPreview] = useState(false)

  // Edit saved item modal state
  const [editingItem, setEditingItem] = useState<EditDraft | null>(null)
  const [updatingItem, setUpdatingItem] = useState(false)
  const [addingSiblingItem, setAddingSiblingItem] = useState(false)
  const [duplicatingId, setDuplicatingId] = useState<string | null>(null)

  // Inline tax toggle & export loading states
  const [togglingTaxReceiptId, setTogglingTaxReceiptId] = useState<string | null>(null)
  const [exportingZip, setExportingZip] = useState(false)
  const [downloadingClaimId, setDownloadingClaimId] = useState<string | null>(null)
  const [sharingItemId, setSharingItemId] = useState<string | null>(null)

  // 5-Second Quick Expense modal state (no receipt file required)
  const [quickExpenseOpen, setQuickExpenseOpen] = useState(false)
  const [savingQuickExpense, setSavingQuickExpense] = useState(false)

  const currentQueueItem = draftQueue[0] || null
  const draft = currentQueueItem?.draft || null
  const file = currentQueueItem?.file || null
  const localPreviewUrl = currentQueueItem?.previewUrl || null

  function readOfflineBackupUser(): { id: string; email: string } | null {
    try {
      const raw = window.localStorage.getItem('rv_auth_backup')
      if (!raw) return null
      const parsed = JSON.parse(raw) as { access_token?: string }
      if (!parsed.access_token) return null
      const payloadPart = parsed.access_token.split('.')[1]
      if (!payloadPart) return null
      const base64 = payloadPart.replace(/-/g, '+').replace(/_/g, '/')
      const json = decodeURIComponent(
        atob(base64)
          .split('')
          .map((c) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
          .join('')
      )
      const claims = JSON.parse(json) as { sub?: string; email?: string }
      if (claims.sub) {
        return { id: claims.sub, email: claims.email || '' }
      }
    } catch {
      // Ignore malformed token
    }
    return null
  }

  useEffect(() => {
    setIsOffline(typeof navigator !== 'undefined' ? !navigator.onLine : false)

    const handleOffline = () => setIsOffline(true)
    const handleOnline = async () => {
      setIsOffline(false)
      const {
        data: { user },
      } = await supabase.auth.getUser()
      if (user) {
        setUserId(user.id)
        setUserEmail(user.email || '')
        const remoteSettings = user.user_metadata?.rv_settings as Partial<UserVaultSettings> | undefined
        if (remoteSettings && typeof remoteSettings === 'object') {
          setUserSettings((prev) => {
            const merged: UserVaultSettings = { ...prev, ...remoteSettings, themeMode: normalizeThemeMode(remoteSettings.themeMode ?? prev.themeMode) }
            applyThemeMode(merged.themeMode)
            saveLocalUserSettings(merged)
            if (!appliedDefaultSpaceRef.current && (merged.defaultWorkspace === 'personal' || merged.defaultWorkspace === 'business')) {
              appliedDefaultSpaceRef.current = true
              setSpaceFilter(merged.defaultWorkspace)
            }
            return merged
          })
        } else {
          applyThemeMode(userSettings.themeMode)
          if (!appliedDefaultSpaceRef.current && (userSettings.defaultWorkspace === 'personal' || userSettings.defaultWorkspace === 'business')) {
          appliedDefaultSpaceRef.current = true
          setSpaceFilter(userSettings.defaultWorkspace)
          }
        }
        await syncPendingOfflineUploads(user.id)
        fetchWarranties(user.id)
      }
    }

    window.addEventListener('offline', handleOffline)
    window.addEventListener('online', handleOnline)

    async function init() {
      const offlineNow = typeof navigator !== 'undefined' && !navigator.onLine

      if (offlineNow) {
        const {
          data: { session },
        } = await supabase.auth.getSession()
        const offlineUser = session?.user
          ? { id: session.user.id, email: session.user.email || '' }
          : readOfflineBackupUser()

        if (!offlineUser) {
          router.push('/login')
          return
        }
        setUserId(offlineUser.id)
        setUserEmail(offlineUser.email)
        setPendingUploads(await getPendingOfflineUploads(offlineUser.id))
        fetchWarranties(offlineUser.id)
        return
      }

      const {
        data: { user },
      } = await supabase.auth.getUser()

      if (!user) {
        const backupUser = readOfflineBackupUser()
        if (backupUser && typeof navigator !== 'undefined' && !navigator.onLine) {
          setIsOffline(true)
          setUserId(backupUser.id)
          setUserEmail(backupUser.email)
          fetchWarranties(backupUser.id)
          return
        }
        router.push('/login')
        return
      }

      setUserId(user.id)
      setUserEmail(user.email || '')
      const queuedOnline = await getPendingOfflineUploads(user.id)
      setPendingUploads(queuedOnline)
      if (queuedOnline.length > 0) {
        await syncPendingOfflineUploads(user.id)
      }
      fetchWarranties(user.id)
    }

    init()

    return () => {
      window.removeEventListener('offline', handleOffline)
      window.removeEventListener('online', handleOnline)
    }
  }, [])

  function showToast(msg: string) {
    setToastMsg(msg)
    setTimeout(() => setToastMsg(''), 4000)
  }

  function clearDraftQueue() {
    for (const item of draftQueue) {
      if (item.previewUrl) URL.revokeObjectURL(item.previewUrl)
    }
    setDraftQueue([])
    setDuplicateWarning(null)
  }

  function advanceDraftQueue() {
    setDuplicateWarning(null)
    setDraftQueue((prev) => {
      if (prev.length === 0) return []
      const [first, ...rest] = prev
      if (first.previewUrl) URL.revokeObjectURL(first.previewUrl)
      return rest
    })
  }

  function updateCurrentDraft(updatedDraft: ParsedReceipt) {
    setDuplicateWarning(null)
    setDraftQueue((prev) => {
      if (prev.length === 0) return prev
      const copy = [...prev]
      copy[0] = { ...copy[0], draft: updatedDraft }
      return copy
    })
  }

  function calculateExpiryDate(purchaseDateStr: string, months: number): string {
    const base = new Date(purchaseDateStr)
    if (Number.isNaN(base.getTime())) {
      return new Date().toISOString().split('T')[0]
    }
    base.setMonth(base.getMonth() + Number(months || 0))
    return base.toISOString().split('T')[0]
  }

  function calculateReturnExpiryDate(purchaseDateStr: string, days: number): string | null {
    const d = Number(days || 0)
    if (d <= 0) return null
    const base = new Date(purchaseDateStr)
    if (Number.isNaN(base.getTime())) return null
    base.setDate(base.getDate() + d)
    return base.toISOString().split('T')[0]
  }

  function matchesSpace(rowSpace?: VaultSpace | null): boolean {
    if (spaceFilter === 'all') return true
    return (rowSpace || 'personal') === spaceFilter
  }

  function matchesPeriod(purchaseDate?: string): boolean {
    if (periodFilter !== 'all') {
      if (!purchaseDate) return false
      const range = getPeriodRange(periodFilter)
      if (range.start && purchaseDate < range.start) return false
      if (range.end && purchaseDate > range.end) return false
    }
    if (bsMonthFilter !== 'all') {
      const m = getBsMonthNumber(purchaseDate)
      if (m !== bsMonthFilter) return false
    }
    return true
  }

  function formatCurrencyTotals(
    rows: WarrantyRow[],
    field: 'total_amount' | 'vat_amount' = 'total_amount'
  ): string {
    const seenReceipts = new Set<string>()
    const totalsByCurrency = new Map<string, number>()

    for (const row of rows) {
      if (!row.receipts || seenReceipts.has(row.receipt_id)) continue
      seenReceipts.add(row.receipt_id)
      const curr = (row.receipts.currency || 'NPR').toUpperCase()
      const amt = Number(row.receipts[field] || 0)
      if (amt > 0 || field === 'total_amount') {
        totalsByCurrency.set(curr, (totalsByCurrency.get(curr) || 0) + amt)
      }
    }

    if (totalsByCurrency.size === 0) return field === 'vat_amount' ? '' : 'NPR 0'
    return Array.from(totalsByCurrency.entries())
      .map(([curr, sum]) => `${curr} ${sum.toLocaleString(undefined, { maximumFractionDigits: 2 })}`)
      .join(' • ')
  }

  async function preCacheRecentMedia(rows: WarrantyRow[]) {
    if (typeof navigator !== 'undefined' && !navigator.onLine) return
    try {
      const cachedPaths = await getCachedMediaPaths()
      const uniqueRecentPaths: string[] = []
      const sorted = [...rows].sort((a, b) =>
        (b.receipts?.purchase_date || '').localeCompare(a.receipts?.purchase_date || '')
      )

      for (const row of sorted) {
        const fp = row.receipts?.file_path
        if (fp && !cachedPaths.has(fp) && !uniqueRecentPaths.includes(fp)) {
          uniqueRecentPaths.push(fp)
          if (uniqueRecentPaths.length >= 20) break
        }
      }

      for (const fp of uniqueRecentPaths) {
        if (typeof navigator !== 'undefined' && !navigator.onLine) break
        const { data, error } = await supabase.storage.from('receipts').createSignedUrl(fp, 900)
        if (!error && data?.signedUrl) {
          const res = await fetch(data.signedUrl)
          if (res.ok) {
            const blob = await res.blob()
            await cacheReceiptMedia(fp, blob)
          }
        }
        await new Promise((r) => setTimeout(r, 250))
      }
    } catch {
      // Ignore background pre-cache errors
    }
  }

  async function fetchWarranties(targetUserId?: string) {
    const uid = targetUserId || userId
    setLoadingList(true)

    if (uid) {
      const cached = await loadCachedWarranties<WarrantyRow>(uid)
      if (cached.length > 0) {
        setWarranties(cached)
        if (typeof navigator !== 'undefined' && !navigator.onLine) {
          setLoadingList(false)
          return
        }
      } else if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setLoadingList(false)
        return
      }
    }

    const { data, error } = await supabase
      .from('warranty_items')
      .select(
        'id, receipt_id, item_name, serial_number, warranty_months, warranty_expires_at, return_window_days, return_expires_at, notes, receipts(merchant_name, seller_pan_vat, invoice_number, purchase_date, taxable_amount, vat_amount, total_amount, currency, category, payment_method, bill_type, notes, is_reimbursable, reimbursed_at, is_vat_claimable, vault_space, is_tax_deductible, file_path)'
      )
      .order('warranty_expires_at', { ascending: true })

    if (!error && data) {
      const rows = data as unknown as WarrantyRow[]
      setWarranties(rows)
      if (uid) {
        await saveCachedWarranties(uid, rows)
      }
      void preCacheRecentMedia(rows)
    } else if (uid) {
      const fallback = await loadCachedWarranties<WarrantyRow>(uid)
      if (fallback.length > 0) {
        setWarranties(fallback)
      }
    }
    setLoadingList(false)
  }

  useEffect(() => {
    if (!userId || typeof window === 'undefined') return
    const params = new URLSearchParams(window.location.search)
    if (params.get('shared') === '1') {
      window.history.replaceState({}, '', '/dashboard')

      ;(async () => {
        try {
          if (!('caches' in window)) return
          const cache = await caches.open('receipt-vault-share-cache')
          const cachedRes = await cache.match('/shared-file')
          if (!cachedRes) return

          const blob = await cachedRes.blob()
          const rawName = cachedRes.headers.get('X-Shared-Filename')
          const fileName = rawName ? decodeURIComponent(rawName) : 'shared-receipt.jpg'
          const file = new File([blob], fileName, {
            type: blob.type || 'image/jpeg',
          })

          await cache.delete('/shared-file')

          const dt = new DataTransfer()
          dt.items.add(file)
          await handleFilesSelect(dt.files)
          showToast(`Loaded shared file: ${fileName}`)
        } catch {
          // Ignore cache read errors
        }
      })()
    }

    async function consumeNativeAndroidShares() {
      try {
        const cap = (window as unknown as {
          Capacitor?: {
            isNativePlatform?: () => boolean
            getPlatform?: () => string
            Plugins?: {
              ReceiptVaultShare?: {
                consumePendingShares?: () => Promise<{
                  files?: Array<{
                    filename: string
                    mimeType: string
                    base64Data: string
                    sharedText?: string
                  }>
                }>
              }
            }
          }
        }).Capacitor

        if (
          !cap?.isNativePlatform?.() ||
          cap?.getPlatform?.() !== 'android' ||
          !cap?.Plugins?.ReceiptVaultShare?.consumePendingShares
        ) {
          return
        }

        const res = await cap.Plugins.ReceiptVaultShare.consumePendingShares()
        const sharedItems = res?.files || []
        if (sharedItems.length === 0) return

        const dt = new DataTransfer()
        for (const item of sharedItems) {
          const binary = atob(item.base64Data)
          const bytes = new Uint8Array(binary.length)
          for (let i = 0; i < binary.length; i++) {
            bytes[i] = binary.charCodeAt(i)
          }
          const file = new File([bytes], item.filename || 'shared-receipt.jpg', {
            type: item.mimeType || 'image/jpeg',
          })
          dt.items.add(file)
        }

        if (dt.files.length > 0) {
          await handleFilesSelect(dt.files)
          showToast(
            dt.files.length === 1
              ? `Loaded shared receipt: ${dt.files[0].name}`
              : `Loaded ${dt.files.length} shared receipts`
          )
        }
      } catch {
        // Ignore native share read errors
      }
    }

    void consumeNativeAndroidShares()
    const onNativeShare = () => {
      void consumeNativeAndroidShares()
    }
    window.addEventListener('receiptVaultShareReceived', onNativeShare)
    return () => {
      window.removeEventListener('receiptVaultShareReceived', onNativeShare)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId])

  async function handleFilesSelect(fileList: FileList | null) {
    clearDraftQueue()
    setErrorMsg('')

    if (!fileList || fileList.length === 0) {
      setSelectedEntries([])
      return
    }

    const allowed = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'application/pdf']
    const validRawFiles: File[] = []
    const rejectedNames: string[] = []

    Array.from(fileList)
      .slice(0, 10)
      .forEach((f) => {
        if (!allowed.includes(f.type) || f.size > 15 * 1024 * 1024) {
          rejectedNames.push(f.name)
        } else {
          validRawFiles.push(f)
        }
      })

    if (fileList.length > 10) {
      setErrorMsg('Maximum 10 files per batch. Only the first 10 valid files were queued.')
    } else if (rejectedNames.length > 0) {
      setErrorMsg(
        `Skipped unsupported or >15MB file(s): ${rejectedNames.join(', ')}. Supported: JPG, PNG, WEBP, PDF.`
      )
    }

    if (validRawFiles.length === 0) {
      setSelectedEntries([])
      return
    }

    setCompressingFiles(true)
    try {
      const optimized: QueuedFileEntry[] = []
      for (const rawFile of validRawFiles) {
        const compressed = await compressReceiptImage(rawFile)
        if (compressed.size <= 10 * 1024 * 1024) {
          optimized.push({ file: compressed, originalBytes: rawFile.size })
        }
      }
      setSelectedEntries(optimized)
    } finally {
      setCompressingFiles(false)
    }
  }

  async function syncPendingOfflineUploads(targetUserId?: string) {
    const uid = targetUserId || userId
    if (!uid || offlineSyncLockRef.current) return
    if (typeof navigator !== 'undefined' && !navigator.onLine) return

    const queue = await getPendingOfflineUploads(uid)
    setPendingUploads(queue)
    if (queue.length === 0) return

    offlineSyncLockRef.current = true
    setSyncingOfflineQueue(true)
    let syncedCount = 0

    try {
      for (const item of queue) {
        if (typeof navigator !== 'undefined' && !navigator.onLine) break

        try {
          const queuedFile = new File([item.blob], item.fileName, {
            type: item.mimeType || 'image/jpeg',
          })

          let parsedDraft: ParsedReceipt | null = null
          try {
            const formData = new FormData()
            formData.append('file', queuedFile)
            const res = await fetch('/api/parse-receipt', {
              method: 'POST',
              body: formData,
            })
            if (res.status === 401) {
              break
            }
            if (res.ok) {
              const data = await res.json()
              const total = Number(data.total_amount || 0)
              const vat = Number(data.vat_amount || 0)
              const taxable =
                data.taxable_amount !== undefined && data.taxable_amount !== null
                  ? Number(data.taxable_amount)
                  : Math.max(0, Number((total - vat).toFixed(2)))
              const hasBusinessTaxSignals = Boolean(data.seller_pan_vat || vat > 0)
              const resolvedSpace: VaultSpace =
                item.vaultSpace === 'business' || hasBusinessTaxSignals ? 'business' : 'personal'

              parsedDraft = {
                merchant_name:
                  data.merchant_name || item.fileName.replace(/\.[^/.]+$/, '') || 'Offline Receipt',
                seller_pan_vat: data.seller_pan_vat || '',
                invoice_number: data.invoice_number || '',
                purchase_date:
                  data.purchase_date || new Date(item.createdAt).toISOString().split('T')[0],
                taxable_amount: taxable,
                vat_amount: vat,
                total_amount: total,
                currency: data.currency || 'NPR',
                category: normalizeCategory(data.category),
                payment_method: normalizePaymentMethod(data.payment_method),
                bill_type: computeBillType({
                  filePath: item.fileName,
                  sellerPanVat: data.seller_pan_vat,
                  vatAmount: vat,
                }),
                vault_space: resolvedSpace,
                is_tax_deductible: hasBusinessTaxSignals || resolvedSpace === 'business',
                items:
                  Array.isArray(data.items) && data.items.length > 0
                    ? data.items.map((ext: ExtractedItem) => ({
                        item_name: ext.item_name || 'Receipt Item',
                        estimated_warranty_months: Number(ext.estimated_warranty_months || 0),
                        return_window_days: Number(ext.return_window_days || 0),
                        serial_number: ext.serial_number || '',
                        notes: 'Synced from offline capture queue',
                      }))
                    : [
                        {
                          item_name: item.fileName.replace(/\.[^/.]+$/, '') || 'Offline Receipt',
                          estimated_warranty_months: 0,
                          return_window_days: 0,
                          notes: 'Synced from offline capture queue',
                        },
                      ],
              }
            }
          } catch {
            // Fall back to saving raw receipt metadata if AI endpoint is unavailable
          }

          if (!parsedDraft) {
            const fallbackName = item.fileName.replace(/\.[^/.]+$/, '') || 'Offline Receipt'
            parsedDraft = {
              merchant_name: fallbackName,
              purchase_date: new Date(item.createdAt).toISOString().split('T')[0],
              taxable_amount: 0,
              vat_amount: 0,
              total_amount: 0,
              currency: 'NPR',
              category: 'General',
              vault_space: item.vaultSpace,
              is_tax_deductible: item.vaultSpace === 'business',
              items: [
                {
                  item_name: fallbackName,
                  estimated_warranty_months: 0,
                  return_window_days: 0,
                  notes: 'Uploaded from offline queue (tap Edit to add details)',
                },
              ],
            }
          }

          const fileExt = item.fileName.split('.').pop() || 'jpg'
          const filePath = `${uid}/${Date.now()}_${Math.random().toString(36).slice(2, 6)}.${fileExt}`

          const { error: uploadError } = await supabase.storage
            .from('receipts')
            .upload(filePath, queuedFile)

          if (uploadError) continue

          await cacheReceiptMedia(filePath, item.blob)

          const resolvedOfflineSpace = parsedDraft.vault_space || item.vaultSpace
          const { data: receiptRow, error: receiptError } = await supabase
            .from('receipts')
            .insert({
              user_id: uid,
              merchant_name: parsedDraft.merchant_name,
              seller_pan_vat: parsedDraft.seller_pan_vat?.trim() || null,
              invoice_number: parsedDraft.invoice_number?.trim() || null,
              purchase_date: parsedDraft.purchase_date,
              taxable_amount: Number(parsedDraft.taxable_amount || 0),
              vat_amount: Number(parsedDraft.vat_amount || 0),
              total_amount: Number(parsedDraft.total_amount || 0),
              currency: parsedDraft.currency || 'NPR',
              category: normalizeCategory(parsedDraft.category),
              payment_method: normalizePaymentMethod(parsedDraft.payment_method),
              bill_type: computeBillType({
                filePath,
                sellerPanVat: parsedDraft.seller_pan_vat,
                vatAmount: parsedDraft.vat_amount,
              }),
              is_vat_claimable: computeIsVatClaimable({
                vaultSpace: resolvedOfflineSpace,
                sellerPanVat: parsedDraft.seller_pan_vat,
                vatAmount: parsedDraft.vat_amount,
              }),
              vault_space: resolvedOfflineSpace,
              is_tax_deductible: Boolean(parsedDraft.is_tax_deductible),
              file_path: filePath,
            })
            .select('id')
            .single()

          if (receiptError || !receiptRow) continue

          const itemsToInsert = parsedDraft.items.map((it) => {
            const months = Number(it.estimated_warranty_months ?? 0)
            const returnDays = Number(it.return_window_days ?? 0)
            return {
              receipt_id: receiptRow.id,
              user_id: uid,
              item_name: it.item_name,
              serial_number: it.serial_number || null,
              notes: it.notes?.trim() || null,
              warranty_months: months,
              warranty_expires_at: calculateExpiryDate(parsedDraft!.purchase_date, months),
              return_window_days: returnDays,
              return_expires_at: calculateReturnExpiryDate(parsedDraft!.purchase_date, returnDays),
            }
          })

          const { error: itemsError } = await supabase
            .from('warranty_items')
            .insert(itemsToInsert)

          if (itemsError) continue

          await removePendingOfflineUpload(item.id)
          syncedCount += 1
          const remaining = await getPendingOfflineUploads(uid)
          setPendingUploads(remaining)
        } catch {
          // Keep item in queue for next retry
        }
      }

      if (syncedCount > 0) {
        await fetchWarranties(uid)
        showToast(
          `Synced ${syncedCount} offline receipt${syncedCount === 1 ? '' : 's'} to your vault!`
        )
      }
    } finally {
      offlineSyncLockRef.current = false
      setSyncingOfflineQueue(false)
    }
  }

  async function handleAnalyzeReceipts() {
    if (selectedEntries.length === 0) return

    const offlineNow = isOffline || (typeof navigator !== 'undefined' && !navigator.onLine)
    if (offlineNow) {
      if (!userId) {
        setErrorMsg('User session not ready. Try again in a moment.')
        return
      }
      setErrorMsg('')
      const targetSpace: VaultSpace = spaceFilter === 'business' ? 'business' : 'personal'
      let queuedCount = 0

      for (const entry of selectedEntries) {
        const saved = await enqueueOfflineUpload({
          userId,
          fileName: entry.file.name,
          mimeType: entry.file.type || 'image/jpeg',
          blob: entry.file,
          vaultSpace: targetSpace,
        })
        if (saved) queuedCount += 1
      }

      const updatedQueue = await getPendingOfflineUploads(userId)
      setPendingUploads(updatedQueue)
      setSelectedEntries([])
      if (multiFileInputRef.current) multiFileInputRef.current.value = ''

      if (queuedCount > 0) {
        showToast(
          `Saved ${queuedCount} receipt${queuedCount === 1 ? '' : 's'} offline â€” will auto-sync when online.`
        )
      } else {
        setErrorMsg('Could not store receipt in offline queue.')
      }
      return
    }

    setParsing(true)
    setErrorMsg('')
    clearDraftQueue()

    const parsedBatch: QueuedDraft[] = []
    const failedFiles: string[] = []

    try {
      for (let i = 0; i < selectedEntries.length; i++) {
        const currentFile = selectedEntries[i].file
        setScanProgress({ current: i + 1, total: selectedEntries.length })

        try {
          const formData = new FormData()
          formData.append('file', currentFile)

          const res = await fetch('/api/parse-receipt', {
            method: 'POST',
            body: formData,
          })

          const data = await res.json()
          if (res.status === 401) {
            router.push('/login')
            return
          }
          if (!res.ok) throw new Error(data.error || 'Failed to parse receipt')

          const total = Number(data.total_amount || 0)
          const vat = Number(data.vat_amount || 0)
          const taxable =
            data.taxable_amount !== undefined && data.taxable_amount !== null
              ? Number(data.taxable_amount)
              : Math.max(0, Number((total - vat).toFixed(2)))

          const hasBusinessTaxSignals = Boolean(data.seller_pan_vat || vat > 0)
          const defaultSpace: VaultSpace =
            spaceFilter === 'business'
              ? 'business'
              : spaceFilter === 'personal'
                ? 'personal'
                : hasBusinessTaxSignals
                  ? 'business'
                  : 'personal'

          const previewUrl = currentFile.type.startsWith('image/')
            ? URL.createObjectURL(currentFile)
            : null

          parsedBatch.push({
            file: currentFile,
            previewUrl,
            draft: {
              ...data,
              category: normalizeCategory(data.category),
              payment_method: normalizePaymentMethod(data.payment_method),
              bill_type: computeBillType({
                filePath: currentFile.name,
                sellerPanVat: data.seller_pan_vat,
                vatAmount: vat,
              }),
              seller_pan_vat: data.seller_pan_vat || '',
              invoice_number: data.invoice_number || '',
              taxable_amount: taxable,
              vat_amount: vat,
              vault_space: defaultSpace,
              is_tax_deductible: hasBusinessTaxSignals || defaultSpace === 'business',
              items: (data.items || []).map((item: ExtractedItem) => ({
                ...item,
                return_window_days: Number(item.return_window_days || 0),
                notes: '',
              })),
            },
          })
        } catch {
          failedFiles.push(currentFile.name)
        }
      }

      setDraftQueue(parsedBatch)
      setSelectedEntries([])
      if (multiFileInputRef.current) multiFileInputRef.current.value = ''

      if (failedFiles.length > 0) {
        setErrorMsg(`Could not scan: ${failedFiles.join(', ')}.`)
      }
    } finally {
      setParsing(false)
      setScanProgress(null)
    }
  }

  function findPotentialDuplicate(candidate: ParsedReceipt): WarrantyRow | undefined {
    const normMerchant = candidate.merchant_name.trim().toLowerCase()
    const normDate = candidate.purchase_date.trim()
    const normTotal = Number(candidate.total_amount || 0)

    return warranties.find((w) => {
      if (!w.receipts) return false
      const sameMerchant = w.receipts.merchant_name.trim().toLowerCase() === normMerchant
      const sameDate = w.receipts.purchase_date === normDate
      const sameTotal = Math.abs(Number(w.receipts.total_amount || 0) - normTotal) < 0.01
      return sameMerchant && sameDate && sameTotal
    })
  }

  async function handleSaveReceipt(forceSave = false) {
    if (!draft || !file || !userId) return

    if (!forceSave) {
      const dup = findPotentialDuplicate(draft)
      if (dup) {
        setDuplicateWarning(
          `Possible duplicate: "${dup.receipts?.merchant_name}" on ${dup.receipts?.purchase_date} for ${dup.receipts?.currency} ${dup.receipts?.total_amount} is already in your vault.`
        )
        return
      }
    }

    setSaving(true)
    setErrorMsg('')
    setDuplicateWarning(null)

    try {
      const fileExt = file.name.split('.').pop() || 'jpg'
      const filePath = `${userId}/${Date.now()}_${Math.random().toString(36).slice(2, 6)}.${fileExt}`

      const { error: uploadError } = await supabase.storage
        .from('receipts')
        .upload(filePath, file)

      if (uploadError) throw uploadError

      const resolvedOnlineSpace = draft.vault_space || 'personal'
      const { data: receiptRow, error: receiptError } = await supabase
        .from('receipts')
        .insert({
          user_id: userId,
          merchant_name: draft.merchant_name,
          seller_pan_vat: draft.seller_pan_vat?.trim() || null,
          invoice_number: draft.invoice_number?.trim() || null,
          purchase_date: draft.purchase_date,
          taxable_amount: Number(draft.taxable_amount || 0),
          vat_amount: Number(draft.vat_amount || 0),
          total_amount: Number(draft.total_amount || 0),
          currency: draft.currency || 'NPR',
          category: normalizeCategory(draft.category),
          payment_method: normalizePaymentMethod(draft.payment_method),
          bill_type: computeBillType({
            filePath,
            sellerPanVat: draft.seller_pan_vat,
            vatAmount: draft.vat_amount,
          }),
          is_vat_claimable: computeIsVatClaimable({
            vaultSpace: resolvedOnlineSpace,
            sellerPanVat: draft.seller_pan_vat,
            vatAmount: draft.vat_amount,
          }),
          vault_space: resolvedOnlineSpace,
          is_tax_deductible: Boolean(draft.is_tax_deductible),
          file_path: filePath,
        })
        .select('id')
        .single()

      if (receiptError) throw receiptError

      const itemsToInsert = draft.items.map((item) => {
        const months = Number(item.estimated_warranty_months ?? 0)
        const returnDays = Number(item.return_window_days ?? 0)
        return {
          receipt_id: receiptRow.id,
          user_id: userId,
          item_name: item.item_name,
          serial_number: item.serial_number || null,
          notes: item.notes?.trim() || null,
          warranty_months: months,
          warranty_expires_at: calculateExpiryDate(draft.purchase_date, months),
          return_window_days: returnDays,
          return_expires_at: calculateReturnExpiryDate(draft.purchase_date, returnDays),
        }
      })

      const { error: itemsError } = await supabase
        .from('warranty_items')
        .insert(itemsToInsert)

      if (itemsError) throw itemsError

      const remainingInBatch = draftQueue.length - 1
      advanceDraftQueue()
      await fetchWarranties()
      showToast(
        remainingInBatch > 0
          ? `Saved! ${remainingInBatch} more receipt${remainingInBatch === 1 ? '' : 's'} left to review.`
          : 'Saved to your vault!'
      )
    } catch (err: any) {
      setErrorMsg(err.message)
    } finally {
      setSaving(false)
    }
  }

  async function handleToggleTaxStatus(w: WarrantyRow) {
    if (!w.receipts || togglingTaxReceiptId) return
    const nextValue = !w.receipts.is_tax_deductible
    setTogglingTaxReceiptId(w.receipt_id)

    try {
      const { error } = await supabase
        .from('receipts')
        .update({ is_tax_deductible: nextValue })
        .eq('id', w.receipt_id)

      if (error) throw error

      setWarranties((prev) =>
        prev.map((row) =>
          row.receipt_id === w.receipt_id && row.receipts
            ? { ...row, receipts: { ...row.receipts, is_tax_deductible: nextValue } }
            : row
        )
      )
      showToast(nextValue ? 'Marked as Tax Deductible' : 'Removed Tax Deductible flag')
    } catch (err: any) {
      setErrorMsg(err.message || 'Could not update tax status.')
    } finally {
      setTogglingTaxReceiptId(null)
    }
  }

  async function handleToggleReimbursed(w: WarrantyRow) {
    if (!w.receipts) return
    const nextReimbursedAt = w.receipts.reimbursed_at ? null : new Date().toISOString()
    setTogglingReimbReceiptId(w.receipt_id)
    setErrorMsg('')

    try {
      const { error } = await supabase
        .from('receipts')
        .update({
          is_reimbursable: true,
          reimbursed_at: nextReimbursedAt,
        })
        .eq('id', w.receipt_id)

      if (error) throw error

      setWarranties((prev) =>
        prev.map((row) =>
          row.receipt_id === w.receipt_id && row.receipts
            ? {
                ...row,
                receipts: {
                  ...row.receipts,
                  is_reimbursable: true,
                  reimbursed_at: nextReimbursedAt,
                },
              }
            : row
        )
      )
      showToast(nextReimbursedAt ? 'Marked as Reimbursed' : 'Marked as Pending Reimbursement')
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'Could not update reimbursement status.'
      setErrorMsg(message)
    } finally {
      setTogglingReimbReceiptId(null)
    }
  }

  function openEditModal(w: WarrantyRow) {
    const total = Number(w.receipts?.total_amount ?? 0)
    const vat = Number(w.receipts?.vat_amount ?? 0)
    const taxable =
      w.receipts?.taxable_amount !== undefined && w.receipts?.taxable_amount !== null
        ? Number(w.receipts.taxable_amount)
        : Math.max(0, Number((total - vat).toFixed(2)))

    setEditingItem({
      id: w.id,
      receipt_id: w.receipt_id,
      item_name: w.item_name,
      serial_number: w.serial_number || '',
      warranty_months: w.warranty_months,
      return_window_days: Number(w.return_window_days || 0),
      notes: w.notes || '',
      merchant_name: w.receipts?.merchant_name || '',
      seller_pan_vat: w.receipts?.seller_pan_vat || '',
      invoice_number: w.receipts?.invoice_number || '',
      purchase_date: w.receipts?.purchase_date || new Date().toISOString().split('T')[0],
      taxable_amount: taxable,
      vat_amount: vat,
      total_amount: total,
      currency: w.receipts?.currency || 'NPR',
      category: normalizeCategory(w.receipts?.category),
      payment_method: normalizePaymentMethod(w.receipts?.payment_method),
      vault_space: w.receipts?.vault_space || 'personal',
      is_tax_deductible: Boolean(w.receipts?.is_tax_deductible),
      is_reimbursable: Boolean(w.receipts?.is_reimbursable),
    })
  }

  async function handleUpdateSavedItem(e: React.FormEvent) {
    e.preventDefault()
    if (!editingItem) return
    setUpdatingItem(true)
    setErrorMsg('')

    try {
      const updatedExpiry = calculateExpiryDate(
        editingItem.purchase_date,
        editingItem.warranty_months
      )
      const updatedReturnExpiry = calculateReturnExpiryDate(
        editingItem.purchase_date,
        editingItem.return_window_days
      )

      const { error: itemErr } = await supabase
        .from('warranty_items')
        .update({
          item_name: editingItem.item_name.trim(),
          serial_number: editingItem.serial_number.trim() || null,
          warranty_months: Number(editingItem.warranty_months || 0),
          warranty_expires_at: updatedExpiry,
          return_window_days: Number(editingItem.return_window_days || 0),
          return_expires_at: updatedReturnExpiry,
          notes: editingItem.notes.trim() || null,
        })
        .eq('id', editingItem.id)

      if (itemErr) throw itemErr

      const existingRow = warranties.find((row) => row.receipt_id === editingItem.receipt_id)
      const { error: receiptErr } = await supabase
        .from('receipts')
        .update({
          merchant_name: editingItem.merchant_name.trim(),
          seller_pan_vat: editingItem.seller_pan_vat.trim() || null,
          invoice_number: editingItem.invoice_number.trim() || null,
          purchase_date: editingItem.purchase_date,
          taxable_amount: Number(editingItem.taxable_amount || 0),
          vat_amount: Number(editingItem.vat_amount || 0),
          total_amount: Number(editingItem.total_amount || 0),
          category: normalizeCategory(editingItem.category),
          payment_method: normalizePaymentMethod(editingItem.payment_method),
          bill_type: computeBillType({
            filePath: existingRow?.receipts?.file_path || null,
            sellerPanVat: editingItem.seller_pan_vat,
            vatAmount: editingItem.vat_amount,
          }),
          is_vat_claimable: computeIsVatClaimable({
            vaultSpace: editingItem.vault_space,
            sellerPanVat: editingItem.seller_pan_vat,
            vatAmount: editingItem.vat_amount,
          }),
          vault_space: editingItem.vault_space,
          is_tax_deductible: editingItem.is_tax_deductible,
          is_reimbursable: editingItem.is_reimbursable,
        })
        .eq('id', editingItem.receipt_id)

      if (receiptErr) throw receiptErr

      setEditingItem(null)
      await fetchWarranties()
      showToast('Item updated!')
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to update item.')
    } finally {
      setUpdatingItem(false)
    }
  }

  async function handleAddSiblingItem() {
    if (!editingItem || !userId) return
    const newName = window.prompt(
      `Add another item covered by this same bill (${editingItem.merchant_name}):`
    )
    if (!newName || !newName.trim()) return

    setAddingSiblingItem(true)
    setErrorMsg('')

    try {
      const expiresAt = calculateExpiryDate(
        editingItem.purchase_date,
        editingItem.warranty_months
      )
      const returnExpiresAt = calculateReturnExpiryDate(
        editingItem.purchase_date,
        editingItem.return_window_days
      )

      const { data: inserted, error: insertErr } = await supabase
        .from('warranty_items')
        .insert({
          user_id: userId,
          receipt_id: editingItem.receipt_id,
          item_name: newName.trim(),
          serial_number: null,
          warranty_months: Number(editingItem.warranty_months || 0),
          warranty_expires_at: expiresAt,
          return_window_days: Number(editingItem.return_window_days || 0),
          return_expires_at: returnExpiresAt,
          notes: null,
        })
        .select('id')
        .single()

      if (insertErr) throw insertErr

      setEditingItem({
        ...editingItem,
        id: inserted.id,
        item_name: newName.trim(),
        serial_number: '',
        notes: '',
      })

      await fetchWarranties()
      showToast(`Added "${newName.trim()}" to this receipt!`)
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to add item to receipt.'
      setErrorMsg(message)
    } finally {
      setAddingSiblingItem(false)
    }
  }

  function closePreview() {
    if (previewUrl && previewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(previewUrl)
    }
    setPreviewUrl(null)
  }

  function handleTriggerAttachProof(item: WarrantyRow) {
    attachProofTargetRef.current = item
    attachProofInputRef.current?.click()
  }

  async function handleAttachProofFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    const target = attachProofTargetRef.current
    e.target.value = ''
    if (!file || !target) return

    setAttachingProofReceiptId(target.receipt_id)
    setErrorMsg('')
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser()
      if (!user) throw new Error('Please sign in again to attach a bill proof.')

      const processedFile = await compressReceiptImage(file)
      const rawExt =
        processedFile.name.split('.').pop()?.toLowerCase() ||
        (processedFile.type === 'application/pdf' ? 'pdf' : 'jpg')
      const ext = rawExt.replace(/[^a-z0-9]/g, '') || 'jpg'
      const storagePath = `${user.id}/${Date.now()}_proof_${target.receipt_id.slice(0, 8)}.${ext}`

      const { error: uploadError } = await supabase.storage
        .from('receipts')
        .upload(storagePath, processedFile, {
          upsert: false,
          contentType: processedFile.type || undefined,
        })
      if (uploadError) throw uploadError

      const nextBillType = computeBillType({
        filePath: storagePath,
        sellerPanVat: target.receipts?.seller_pan_vat,
        vatAmount: target.receipts?.vat_amount,
      })

      const { error: updateError } = await supabase
        .from('receipts')
        .update({ file_path: storagePath, bill_type: nextBillType })
        .eq('id', target.receipt_id)

      if (updateError) {
        await supabase.storage.from('receipts').remove([storagePath]).catch(() => {})
        throw updateError
      }

      setWarranties((prev) =>
        prev.map((row) =>
          row.receipt_id === target.receipt_id && row.receipts
            ? {
                ...row,
                receipts: {
                  ...row.receipts,
                  file_path: storagePath,
                  bill_type: nextBillType,
                },
              }
            : row
        )
      )
      showToast(`Bill proof attached to "${target.item_name}"!`)
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to attach bill proof.'
      setErrorMsg(message)
    } finally {
      setAttachingProofReceiptId(null)
      attachProofTargetRef.current = null
    }
  }

  async function handleViewReceipt(filePath?: string, title?: string) {
    if (!filePath) return
    setLoadingPreview(true)
    setErrorMsg('')
    setPreviewTitle(title || 'Receipt Document')
    setPreviewIsPdf(filePath.toLowerCase().endsWith('.pdf'))

    if (previewUrl && previewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(previewUrl)
    }

    const cachedBlob = await getCachedReceiptMedia(filePath)
    if (cachedBlob) {
      setPreviewUrl(URL.createObjectURL(cachedBlob))
      setLoadingPreview(false)
      return
    }

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setErrorMsg('This receipt file is not saved offline yet. Open it once while online to cache it.')
      setLoadingPreview(false)
      return
    }

    const { data, error } = await supabase.storage
      .from('receipts')
      .createSignedUrl(filePath, 3600)

    if (!error && data?.signedUrl) {
      try {
        const res = await fetch(data.signedUrl)
        if (res.ok) {
          const blob = await res.blob()
          await cacheReceiptMedia(filePath, blob)
          setPreviewUrl(URL.createObjectURL(blob))
        } else {
          setPreviewUrl(data.signedUrl)
        }
      } catch {
        setPreviewUrl(data.signedUrl)
      }
    } else {
      setErrorMsg('Could not load receipt file.')
    }
    setLoadingPreview(false)
  }

  function openQuickExpenseModal() {
    setQuickExpenseOpen(true)
  }

  async function handleSaveQuickExpense(input: QuickExpenseInput) {
    if (!userId) return
    setSavingQuickExpense(true)
    setErrorMsg('')

    try {
      const total = Number(input.total_amount || 0)
      const vat = Number(input.vat_amount || 0)
      const taxable = Math.max(0, Number((total - vat).toFixed(2)))
      const billType = computeBillType({
        filePath: null,
        sellerPanVat: input.seller_pan_vat,
        vatAmount: vat,
      })
      const isVatClaimable = computeIsVatClaimable({
        vaultSpace: input.vault_space,
        sellerPanVat: input.seller_pan_vat,
        vatAmount: vat,
      })

      const { data: receiptRow, error: receiptErr } = await supabase
        .from('receipts')
        .insert({
          user_id: userId,
          merchant_name: input.merchant_name.trim() || 'Quick Expense',
          seller_pan_vat: input.seller_pan_vat.trim() || null,
          invoice_number: input.invoice_number.trim() || null,
          purchase_date: input.purchase_date,
          taxable_amount: taxable,
          vat_amount: vat,
          total_amount: total,
          currency: input.currency || 'NPR',
          category: normalizeCategory(input.category),
          payment_method: normalizePaymentMethod(input.payment_method),
          bill_type: billType,
          notes: input.notes.trim() || null,
          is_reimbursable: Boolean(input.is_reimbursable),
          is_vat_claimable: isVatClaimable,
          vault_space: input.vault_space,
          is_tax_deductible: Boolean(input.is_tax_deductible),
          file_path: '',
        })
        .select('id')
        .single()

      if (receiptErr) throw receiptErr

      const expiresAt = calculateExpiryDate(input.purchase_date, input.warranty_months)
      const returnExpiresAt = calculateReturnExpiryDate(
        input.purchase_date,
        input.return_window_days
      )

      const { error: itemErr } = await supabase.from('warranty_items').insert({
        user_id: userId,
        receipt_id: receiptRow.id,
        item_name: input.item_name.trim() || input.merchant_name.trim(),
        serial_number: input.serial_number.trim() || null,
        warranty_months: Number(input.warranty_months || 0),
        warranty_expires_at: expiresAt,
        return_window_days: Number(input.return_window_days || 0),
        return_expires_at: returnExpiresAt,
        notes: input.notes.trim() || null,
      })

      if (itemErr) throw itemErr

      setQuickExpenseOpen(false)
      await fetchWarranties()
      showToast('Expense logged!')
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to save expense.'
      setErrorMsg(message)
    } finally {
      setSavingQuickExpense(false)
    }
  }

  function extractPhoneFromNotes(notes: string | null): string | null {
    if (!notes) return null
    const match = notes.match(/(?:\+?\d[\d\s\-()]{6,}\d)/)
    return match ? match[0].trim() : null
  }

  async function handleDuplicateItem(w: WarrantyRow) {
    if (!userId) return
    setDuplicatingId(w.id)
    setErrorMsg('')

    try {
      const clonedName = `${w.item_name} (Copy)`
      const { data: inserted, error } = await supabase
        .from('warranty_items')
        .insert({
          user_id: userId,
          receipt_id: w.receipt_id,
          item_name: clonedName,
          serial_number: null,
          warranty_months: Number(w.warranty_months || 0),
          warranty_expires_at: w.warranty_expires_at,
          return_window_days: Number(w.return_window_days || 0),
          return_expires_at: w.return_expires_at,
          notes: w.notes || null,
        })
        .select('id')
        .single()

      if (error) throw error

      await fetchWarranties()
      showToast(`Duplicated "${w.item_name}" â€” add its serial number if needed!`)

      openEditModal({
        ...w,
        id: inserted.id,
        item_name: clonedName,
        serial_number: null,
      })
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to duplicate item.'
      setErrorMsg(message)
    } finally {
      setDuplicatingId(null)
    }
  }

  async function handleCopyProofLink(item: WarrantyRow) {
    const filePath = item.receipts?.file_path
    if (!filePath) {
      setErrorMsg('No receipt file attached to share.')
      return
    }
    setSharingItemId(item.id)
    setErrorMsg('')
    try {
      const { data, error } = await supabase.storage
        .from('receipts')
        .createSignedUrl(filePath, 604800)

      if (error || !data?.signedUrl) {
        throw error || new Error('Could not generate shareable link.')
      }

      await navigator.clipboard.writeText(data.signedUrl)
      showToast('7-day proof link copied! Ready to paste in WhatsApp or Viber.')
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to copy proof link.'
      setErrorMsg(message)
    } finally {
      setSharingItemId(null)
    }
  }

  async function handleDeleteItem(item: WarrantyRow) {
    const confirmed = window.confirm(`Delete "${item.item_name}" from your vault?`)
    if (!confirmed) return

    const { error } = await supabase.from('warranty_items').delete().eq('id', item.id)

    if (!error) {
      const remainingForReceipt = warranties.filter(
        (w) => w.receipt_id === item.receipt_id && w.id !== item.id
      )
      if (remainingForReceipt.length === 0) {
        if (item.receipts?.file_path) {
          await supabase.storage.from('receipts').remove([item.receipts.file_path])
        }
        await supabase.from('receipts').delete().eq('id', item.receipt_id)
      }

      setWarranties((prev) => prev.filter((w) => w.id !== item.id))
      showToast('Item removed from vault.')
    } else {
      setErrorMsg(error.message)
    }
  }

  function handleDownloadCalendarReminder(w: WarrantyRow) {
    const today = new Date()
    const hasActiveReturn =
      w.return_expires_at && getDaysRemaining(w.return_expires_at) >= 0

    let targetDateStr = w.warranty_expires_at
    let leadDays = 14
    let eventSummary = `Warranty Expiring Soon: ${w.item_name}`

    if (hasActiveReturn && w.return_expires_at) {
      targetDateStr = w.return_expires_at
      leadDays = 2
      eventSummary = `Store Return Window Closing: ${w.item_name}`
    }

    const expiry = new Date(targetDateStr)
    if (Number.isNaN(expiry.getTime())) return

    const reminderDate = new Date(expiry)
    reminderDate.setDate(reminderDate.getDate() - leadDays)
    const eventDate = reminderDate > today ? reminderDate : expiry

    const formatIcsDate = (d: Date) => d.toISOString().split('T')[0].replace(/-/g, '')
    const nextDay = new Date(eventDate)
    nextDay.setDate(nextDay.getDate() + 1)

    const escapeIcs = (str: string) =>
      str.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n')

    const descLines = [
      hasActiveReturn
        ? `Store return/exchange window for ${w.item_name} closes on ${w.return_expires_at}.`
        : `Warranty for ${w.item_name} expires on ${w.warranty_expires_at}.`,
      `Seller: ${w.receipts?.merchant_name || 'Unknown'}`,
      w.serial_number ? `Serial Number: ${w.serial_number}` : '',
      w.receipts?.invoice_number ? `Invoice/Bill No: ${w.receipts.invoice_number}` : '',
      w.notes ? `Service Notes: ${w.notes}` : '',
      `Vault Link: https://vault.sanjaysubedi.com.np/dashboard`,
    ].filter(Boolean)

    const icsContent = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Receipt & Warranty Vault//EN',
      'BEGIN:VEVENT',
      `UID:reminder-${w.id}-${hasActiveReturn ? 'ret' : 'war'}@receipt-vault`,
      `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').split('.')[0]}Z`,
      `DTSTART;VALUE=DATE:${formatIcsDate(eventDate)}`,
      `DTEND;VALUE=DATE:${formatIcsDate(nextDay)}`,
      `SUMMARY:${escapeIcs(eventSummary)}`,
      `DESCRIPTION:${escapeIcs(descLines.join('\n'))}`,
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\r\n')

    const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `reminder_${w.item_name.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 25)}.ics`
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
    showToast(
      hasActiveReturn
        ? 'Return-window calendar reminder (.ics) downloaded!'
        : 'Warranty calendar reminder (.ics) downloaded!'
    )
  }

  async function handleDownloadClaimPacket(w: WarrantyRow) {
    setDownloadingClaimId(w.id)
    try {
      const zip = new JSZip()
      const daysLeft = getDaysRemaining(w.warranty_expires_at)

      const summaryText = [
        '====================================================',
        '           WARRANTY CLAIM READINESS PACKET          ',
        '====================================================',
        '',
        `Item Name:         ${w.item_name}`,
        `Vault Space:       ${(w.receipts?.vault_space || 'personal').toUpperCase()}`,
        `Serial Number:     ${w.serial_number || 'Not recorded'}`,
        `Purchase Date:     ${w.receipts?.purchase_date || 'Unknown'}`,
        w.return_expires_at ? `Return Deadline:   ${w.return_expires_at} (${w.return_window_days} days)` : '',
        `Warranty Period:   ${w.warranty_months} months`,
        `Expiration Date:   ${w.warranty_expires_at} (${daysLeft >= 0 ? `${daysLeft} days remaining` : 'Expired'})`,
        '',
        '--- SELLER & INVOICE DETAILS ---',
        `Seller / Store:    ${w.receipts?.merchant_name || 'Unknown'}`,
        `Seller PAN/VAT:    ${w.receipts?.seller_pan_vat || 'N/A'}`,
        `Invoice / Bill No: ${w.receipts?.invoice_number || 'N/A'}`,
        `Purchase Total:    ${w.receipts?.currency || 'NPR'} ${w.receipts?.total_amount ?? 0}`,
        '',
        '--- SERVICE CENTER / CLAIM NOTES ---',
        `${w.notes || 'None recorded.'}`,
        '',
        `Generated by Receipt & Warranty Vault on ${new Date().toISOString().split('T')[0]}`,
      ]
        .filter((line) => line !== '')
        .join('\n')

      zip.file('Warranty_Claim_Summary.txt', summaryText)

      const filePath = w.receipts?.file_path
      if (filePath) {
        const { data, error } = await supabase.storage.from('receipts').download(filePath)
        if (!error && data) {
          const ext = filePath.split('.').pop() || 'jpg'
          zip.file(`Proof_Of_Purchase.${ext}`, data)
        }
      }

      const zipBlob = await zip.generateAsync({ type: 'blob' })
      const url = URL.createObjectURL(zipBlob)
      const link = document.createElement('a')
      link.href = url
      link.download = `claim_packet_${w.item_name.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 25)}.zip`
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
      URL.revokeObjectURL(url)
      showToast('Warranty Claim Packet ZIP downloaded!')
    } catch (err: any) {
      setErrorMsg(err.message || 'Could not build claim packet.')
    } finally {
      setDownloadingClaimId(null)
    }
  }

  function getExportMeta() {
    const spaceLabel =
      spaceFilter === 'all'
        ? 'All Spaces (Personal + Business)'
        : spaceFilter === 'business'
          ? 'Business Space'
          : 'Personal Space'
    return {
      businessName: userSettings.businessName,
      businessPanVat: userSettings.businessPanVat,
      spaceLabel,
      periodLabel:
        PERIOD_RANGES[periodFilter].label +
        (bsMonthFilter !== 'all'
          ? ` - ${FISCAL_MONTH_OPTIONS.find((m) => m.month === bsMonthFilter)?.label || ''}`
          : ''),
    }
  }

  async function blobToBase64(blob: Blob): Promise<string> {
    const buf = await blob.arrayBuffer()
    const bytes = new Uint8Array(buf)
    let binary = ''
    const chunkSize = 0x8000
    for (let i = 0; i < bytes.length; i += chunkSize) {
      binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize))
    }
    return btoa(binary)
  }

  async function triggerBlobDownload(blob: Blob, filename: string) {
    const cap = (window as unknown as {
      Capacitor?: {
        isNativePlatform?: () => boolean
        getPlatform?: () => string
        Plugins?: {
          ReceiptVaultExport?: {
            saveAndShareFile?: (opts: {
              filename: string
              base64Data: string
              mimeType: string
              shareSheet?: boolean
            }) => Promise<{ savedLocation?: string }>
          }
        }
      }
    }).Capacitor

    if (
      cap?.isNativePlatform?.() &&
      cap?.getPlatform?.() === 'android' &&
      cap?.Plugins?.ReceiptVaultExport?.saveAndShareFile
    ) {
      try {
        const base64Data = await blobToBase64(blob)
        const res = await cap.Plugins.ReceiptVaultExport.saveAndShareFile({
          filename,
          base64Data,
          mimeType: blob.type || 'application/octet-stream',
          shareSheet: true,
        })
        showToast(
          res?.savedLocation
            ? `Saved to ${res.savedLocation}`
            : `Saved ${filename} to Downloads`
        )
        return
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Native export failed; trying browser fallback.'
        showToast(msg)
      }
    }

    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = filename
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
  }

  async function handleExportFilteredCsv() {
    if (filteredWarranties.length === 0) {
      showToast(`No records in this view to export (${PERIOD_RANGES[periodFilter].label}).`)
      return
    }
    const csvText = buildExpenseLedgerCsv(filteredWarranties, getExportMeta())
    const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8;' })
    await triggerBlobDownload(
      blob,
      `receiptvault_ledger_${spaceFilter}_${periodFilter}_${new Date().toISOString().split('T')[0]}.csv`
    )
    showToast(`Exported ${filteredWarranties.length} ledger rows to CSV!`)
  }

  async function handleExportTaxCsv() {
    const taxItems = warranties.filter(
      (w) =>
        w.receipts?.is_tax_deductible &&
        matchesSpace(w.receipts?.vault_space) &&
        matchesPeriod(w.receipts?.purchase_date)
    )
    if (taxItems.length === 0) {
      showToast(`No tax-deductible items in this view (${PERIOD_RANGES[periodFilter].label}).`)
      return
    }

    const csvText = buildExpenseLedgerCsv(taxItems, getExportMeta())
    const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8;' })
    await triggerBlobDownload(
      blob,
      `pan_vat_tax_${spaceFilter}_${periodFilter}_${new Date().toISOString().split('T')[0]}.csv`
    )
    showToast('CA / PAN-VAT Tax CSV downloaded!')
  }

  async function handleExportTaxZip() {
    const taxItems = warranties.filter(
      (w) =>
        w.receipts?.is_tax_deductible &&
        matchesSpace(w.receipts?.vault_space) &&
        matchesPeriod(w.receipts?.purchase_date)
    )
    if (taxItems.length === 0) {
      showToast(`No tax-deductible items in this view (${PERIOD_RANGES[periodFilter].label}).`)
      return
    }

    setExportingZip(true)
    try {
      const meta = getExportMeta()
      const zip = new JSZip()
      zip.file(`00_CA_Summary_${spaceFilter}_${periodFilter}.txt`, buildCaSummaryText(taxItems, meta))
      zip.file(`01_Expense_Ledger_${spaceFilter}_${periodFilter}.csv`, buildExpenseLedgerCsv(taxItems, meta))
      zip.file(`02_VAT_Purchase_Register_${spaceFilter}_${periodFilter}.csv`, buildVatRegisterCsv(taxItems, meta))

      const folders = {
        VAT_Invoices: zip.folder('VAT_Invoices'),
        PAN_Bills: zip.folder('PAN_Bills'),
        General_Receipts: zip.folder('General_Receipts'),
      }
      const downloadedReceiptIds = new Set<string>()

      for (const item of taxItems) {
        const filePath = item.receipts?.file_path
        if (!filePath || downloadedReceiptIds.has(item.receipt_id)) continue
        downloadedReceiptIds.add(item.receipt_id)

        const { data, error } = await supabase.storage.from('receipts').download(filePath)
        if (error || !data) continue

        const loc = getZipProofLocation(item)
        if (loc.folder && loc.filename) {
          folders[loc.folder]?.file(loc.filename, data)
        }
      }

      const zipBlob = await zip.generateAsync({ type: 'blob' })
      triggerBlobDownload(
        zipBlob,
        `ca_tax_pack_${spaceFilter}_${periodFilter}_${new Date().toISOString().split('T')[0]}.zip`
      )
      showToast('Accountant CA Pack ZIP downloaded (CSV + VAT Register + Proof Folders)!')
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to generate ZIP archive.'
      setErrorMsg(message)
    } finally {
      setExportingZip(false)
    }
  }

  async function handleLogout() {
    await clearOfflineVault().catch(() => {})
    await supabase.auth.signOut()
    router.push('/login')
  }

  function getDaysRemaining(expiryDateStr: string) {
    const today = new Date()
    const expiry = new Date(expiryDateStr)
    const diffTime = expiry.getTime() - today.getTime()
    return Math.ceil(diffTime / (1000 * 60 * 60 * 24))
  }

  const totalOriginalBytes = selectedEntries.reduce((sum, e) => sum + e.originalBytes, 0)
  const totalOptimizedBytes = selectedEntries.reduce((sum, e) => sum + e.file.size, 0)
  const savedPercent =
    totalOriginalBytes > 0 && totalOptimizedBytes < totalOriginalBytes
      ? Math.round(((totalOriginalBytes - totalOptimizedBytes) / totalOriginalBytes) * 100)
      : 0

  // Space & Period-aware Summary Metrics
  const scopedWarranties = warranties.filter(
    (w) => matchesSpace(w.receipts?.vault_space) && matchesPeriod(w.receipts?.purchase_date)
  )
  const activeWarrantyRows = scopedWarranties.filter(
    (w) => w.warranty_months > 0 && getDaysRemaining(w.warranty_expires_at) >= 0
  )
  const activeReturnCount = scopedWarranties.filter(
    (w) => w.return_expires_at && getDaysRemaining(w.return_expires_at) >= 0
  ).length
  const expiringCount = scopedWarranties.filter((w) => {
    const d = getDaysRemaining(w.warranty_expires_at)
    return w.warranty_months > 0 && d >= 0 && d <= 30
  }).length
  const taxRows = scopedWarranties.filter((w) => w.receipts?.is_tax_deductible)
  const reclaimableVatSummary = formatCurrencyTotals(taxRows, 'vat_amount')

  const totalSpendSummary = formatCurrencyTotals(scopedWarranties) || 'NPR 0'
  const personalScopedRows = scopedWarranties.filter(
    (w) => (w.receipts?.vault_space || 'personal') === 'personal'
  )
  const businessScopedRows = scopedWarranties.filter(
    (w) => w.receipts?.vault_space === 'business'
  )
  const personalSpendSummary = formatCurrencyTotals(personalScopedRows) || 'NPR 0'
  const businessSpendSummary = formatCurrencyTotals(businessScopedRows) || 'NPR 0'

  const vatClaimableRows = scopedWarranties.filter(
    (w) =>
      Boolean(w.receipts?.is_vat_claimable) ||
      (detectNepalVatBracket(w) === '13%' &&
        computeIsVatClaimable({
          vaultSpace: w.receipts?.vault_space || 'personal',
          sellerPanVat: w.receipts?.seller_pan_vat,
          vatAmount: w.receipts?.vat_amount,
        }))
  )
  const vatClaimableSummary = formatCurrencyTotals(vatClaimableRows, 'vat_amount') || 'NPR 0'

  const pendingReimbRows = scopedWarranties.filter(
    (w) => Boolean(w.receipts?.is_reimbursable) && !w.receipts?.reimbursed_at
  )
  const pendingReimbSummary = formatCurrencyTotals(pendingReimbRows) || 'NPR 0'

  // Spend, Category & Payment Insights Aggregation (Deduplicated per receipt)
  const uniqueScopedReceipts = Array.from(
    new Map(
      scopedWarranties
        .filter((w) => w.receipts)
        .map((w) => [w.receipt_id, w.receipts!])
    ).values()
  )

  const proofBackedReceiptCount = uniqueScopedReceipts.filter((r) => Boolean(r.file_path)).length
  const unbilledReceiptCount = uniqueScopedReceipts.length - proofBackedReceiptCount
  const proofCoveragePct =
    uniqueScopedReceipts.length > 0
      ? Math.round((proofBackedReceiptCount / uniqueScopedReceipts.length) * 100)
      : 100

  const personalRawTotal = uniqueScopedReceipts
    .filter((r) => (r.vault_space || 'personal') === 'personal')
    .reduce((sum, r) => sum + Number(r.total_amount || 0), 0)
  const businessRawTotal = uniqueScopedReceipts
    .filter((r) => r.vault_space === 'business')
    .reduce((sum, r) => sum + Number(r.total_amount || 0), 0)
  const combinedRawTotal = personalRawTotal + businessRawTotal
  const personalSharePct =
    combinedRawTotal > 0 ? Math.round((personalRawTotal / combinedRawTotal) * 100) : 0
  const businessSharePct = combinedRawTotal > 0 ? 100 - personalSharePct : 0

  const categoryBreakdown = (() => {
    const map = new Map<
      ExpenseCategory,
      {
        categoryKey: ExpenseCategory
        category: string
        count: number
        currencyTotals: Map<string, number>
        rawSum: number
      }
    >()
    for (const r of uniqueScopedReceipts) {
      const catKey = normalizeCategory(r.category)
      const catLabel = getCategoryMeta(catKey).label
      const curr = (r.currency || 'NPR').toUpperCase()
      const amt = Number(r.total_amount || 0)
      if (!map.has(catKey)) {
        map.set(catKey, {
          categoryKey: catKey,
          category: catLabel,
          count: 0,
          currencyTotals: new Map(),
          rawSum: 0,
        })
      }
      const entry = map.get(catKey)!
      entry.count += 1
      entry.rawSum += amt
      entry.currencyTotals.set(curr, (entry.currencyTotals.get(curr) || 0) + amt)
    }
    return Array.from(map.values()).sort((a, b) => b.rawSum - a.rawSum)
  })()

  const maxCategorySum = categoryBreakdown[0]?.rawSum || 1

  const paymentBreakdown = (() => {
    const map = new Map<
      PaymentMethod,
      {
        methodKey: PaymentMethod
        label: string
        count: number
        currencyTotals: Map<string, number>
        rawSum: number
      }
    >()
    for (const r of uniqueScopedReceipts) {
      const pmKey = normalizePaymentMethod(r.payment_method)
      const pmLabel = getPaymentMethodMeta(pmKey).label
      const curr = (r.currency || 'NPR').toUpperCase()
      const amt = Number(r.total_amount || 0)
      if (!map.has(pmKey)) {
        map.set(pmKey, {
          methodKey: pmKey,
          label: pmLabel,
          count: 0,
          currencyTotals: new Map(),
          rawSum: 0,
        })
      }
      const entry = map.get(pmKey)!
      entry.count += 1
      entry.rawSum += amt
      entry.currencyTotals.set(curr, (entry.currencyTotals.get(curr) || 0) + amt)
    }
    return Array.from(map.values()).sort((a, b) => b.rawSum - a.rawSum)
  })()

  const maxPaymentSum = paymentBreakdown[0]?.rawSum || 1

  const topMerchants = (() => {
    const map = new Map<
      string,
      { merchant: string; count: number; currencyTotals: Map<string, number>; rawSum: number }
    >()
    for (const r of uniqueScopedReceipts) {
      const name = (r.merchant_name || 'Unknown').trim() || 'Unknown'
      const curr = (r.currency || 'NPR').toUpperCase()
      const amt = Number(r.total_amount || 0)
      if (!map.has(name)) {
        map.set(name, { merchant: name, count: 0, currencyTotals: new Map(), rawSum: 0 })
      }
      const entry = map.get(name)!
      entry.count += 1
      entry.rawSum += amt
      entry.currencyTotals.set(curr, (entry.currencyTotals.get(curr) || 0) + amt)
    }
    return Array.from(map.values())
      .sort((a, b) => b.rawSum - a.rawSum)
      .slice(0, 4)
  })()

  const monthlyTrend = (() => {
    const map = new Map<string, { monthKey: string; rawSum: number; count: number }>()
    for (const r of uniqueScopedReceipts) {
      if (!r.purchase_date || r.purchase_date.length < 7) continue
      const key = r.purchase_date.slice(0, 7) // YYYY-MM
      if (!map.has(key)) {
        map.set(key, { monthKey: key, rawSum: 0, count: 0 })
      }
      const entry = map.get(key)!
      entry.rawSum += Number(r.total_amount || 0)
      entry.count += 1
    }
    return Array.from(map.values())
      .sort((a, b) => a.monthKey.localeCompare(b.monthKey))
      .slice(-6)
  })()

  const maxMonthlySum = Math.max(...monthlyTrend.map((m) => m.rawSum), 1)

  const resolveRowBillType = (w: WarrantyRow): BillType =>
    w.receipts?.bill_type ||
    computeBillType({
      filePath: w.receipts?.file_path,
      sellerPanVat: w.receipts?.seller_pan_vat,
      vatAmount: w.receipts?.vat_amount,
    })

  const vatInvoiceCount = scopedWarranties.filter(
    (w) => resolveRowBillType(w) === 'vat_invoice'
  ).length
  const noBillCount = scopedWarranties.filter(
    (w) => !w.receipts?.file_path || resolveRowBillType(w) === 'no_bill'
  ).length
  const reimbursableCount = scopedWarranties.filter((w) =>
    Boolean(w.receipts?.is_reimbursable)
  ).length

  // Business & Tax CA Audit-Readiness Checks
  const vatFilingDeadline = getNextVatFilingDeadline()

  const { auditIssuesByReceiptId, auditMetrics } = (() => {
    const map = new Map<string, string[]>()
    const invoiceKeyCounts = new Map<string, number>()
    const vendorTotalsWithoutPan = new Map<string, { name: string; total: number; receiptIds: string[] }>()

    const candidateReceipts = Array.from(
      new Map(
        scopedWarranties
          .filter(
            (w) =>
              w.receipts &&
              (w.receipts.vault_space === 'business' || Boolean(w.receipts.is_tax_deductible))
          )
          .map((w) => [w.receipt_id, w])
      ).values()
    )

    for (const w of candidateReceipts) {
      const r = w.receipts!
      const pan = (r.seller_pan_vat || '').replace(/[^0-9]/g, '')
      const inv = (r.invoice_number || '').trim().toLowerCase()
      if (pan.length === 9 && inv) {
        const dupKey = `${pan}::${inv}`
        invoiceKeyCounts.set(dupKey, (invoiceKeyCounts.get(dupKey) || 0) + 1)
      }
      if (pan.length !== 9) {
        const vendorKey = (r.merchant_name || 'Unknown').trim().toLowerCase()
        const entry = vendorTotalsWithoutPan.get(vendorKey) || {
          name: r.merchant_name || 'Unknown',
          total: 0,
          receiptIds: [],
        }
        entry.total += Number(r.total_amount || 0)
        entry.receiptIds.push(w.receipt_id)
        vendorTotalsWithoutPan.set(vendorKey, entry)
      }
    }

    const anusuchi13Over1LReceiptIds = new Set<string>()
    let anusuchi13VendorCount = 0
    for (const entry of vendorTotalsWithoutPan.values()) {
      if (entry.total > 100000) {
        anusuchi13VendorCount += 1
        for (const id of entry.receiptIds) anusuchi13Over1LReceiptIds.add(id)
      }
    }

    let missingPanCount = 0
    let missingInvoiceCount = 0
    let missingProofCount = 0
    let duplicateBillCount = 0

    for (const w of candidateReceipts) {
      const r = w.receipts!
      const issues: string[] = []
      const pan = (r.seller_pan_vat || '').replace(/[^0-9]/g, '')
      const inv = (r.invoice_number || '').trim()

      if (pan.length !== 9) {
        issues.push('Missing/invalid 9-digit PAN')
        missingPanCount += 1
      }
      if (!inv) {
        issues.push('Missing invoice #')
        missingInvoiceCount += 1
      }
      if (!r.file_path) {
        issues.push('Missing bill proof')
        missingProofCount += 1
      }
      if (pan.length === 9 && inv) {
        const dupKey = `${pan}::${inv.toLowerCase()}`
        if ((invoiceKeyCounts.get(dupKey) || 0) > 1) {
          issues.push('Duplicate PAN + invoice #')
          duplicateBillCount += 1
        }
      }
      if (anusuchi13Over1LReceiptIds.has(w.receipt_id)) {
        issues.push('Anusuchi 13 (>NPR 1L) PAN required')
      }

      if (issues.length > 0) {
        map.set(w.receipt_id, issues)
      }
    }

    return {
      auditIssuesByReceiptId: map,
      auditMetrics: {
        checkedCount: candidateReceipts.length,
        flaggedReceiptCount: map.size,
        missingPanCount,
        missingInvoiceCount,
        missingProofCount,
        duplicateBillCount,
        anusuchi13VendorCount,
      },
    }
  })()

  // Filter, search & sort logic
  const filteredWarranties = scopedWarranties
    .filter((w) => {
      const daysLeft = getDaysRemaining(w.warranty_expires_at)
      const hasWarranty = w.warranty_months > 0
      const hasActiveReturn = Boolean(
        w.return_expires_at && getDaysRemaining(w.return_expires_at) >= 0
      )
      const rowCategory = normalizeCategory(w.receipts?.category)
      const rowPayment = normalizePaymentMethod(w.receipts?.payment_method)
      const rowBillType = resolveRowBillType(w)
      const catLabel = getCategoryMeta(rowCategory).label.toLowerCase()
      const pmLabel = getPaymentMethodMeta(rowPayment).label.toLowerCase()
      const billLabel = getBillTypeMeta(rowBillType).label.toLowerCase()

      const q = searchQuery.toLowerCase()
      const matchesSearch =
        !q ||
        w.item_name.toLowerCase().includes(q) ||
        (w.receipts?.merchant_name || '').toLowerCase().includes(q) ||
        (w.serial_number || '').toLowerCase().includes(q) ||
        (w.notes || '').toLowerCase().includes(q) ||
        (w.receipts?.notes || '').toLowerCase().includes(q) ||
        (w.receipts?.category || '').toLowerCase().includes(q) ||
        catLabel.includes(q) ||
        pmLabel.includes(q) ||
        billLabel.includes(q) ||
        (w.receipts?.seller_pan_vat || '').toLowerCase().includes(q) ||
        (w.receipts?.invoice_number || '').toLowerCase().includes(q) ||
        formatBsIso(w.receipts?.purchase_date).toLowerCase().includes(q) ||
        formatBsShort(w.receipts?.purchase_date).toLowerCase().includes(q)

      if (!matchesSearch) return false
      if (categoryFilter !== 'all' && rowCategory !== categoryFilter) return false
      if (paymentFilter !== 'all' && rowPayment !== paymentFilter) return false
      if (statusFilter === 'vat_invoices') return rowBillType === 'vat_invoice'
      if (statusFilter === 'no_bill') return !w.receipts?.file_path || rowBillType === 'no_bill'
      if (statusFilter === 'audit_issues') return (auditIssuesByReceiptId.get(w.receipt_id)?.length || 0) > 0
      if (statusFilter === 'reimbursable') return Boolean(w.receipts?.is_reimbursable)
      if (statusFilter === 'returnable') return hasActiveReturn
      if (statusFilter === 'active') return hasWarranty && daysLeft > 30
      if (statusFilter === 'expiring') return hasWarranty && daysLeft >= 0 && daysLeft <= 30
      if (statusFilter === 'expired') return hasWarranty && daysLeft < 0
      if (statusFilter === 'receipt_only') return !hasWarranty && !hasActiveReturn
      if (statusFilter === 'tax') return Boolean(w.receipts?.is_tax_deductible)
      return true
    })
    .sort((a, b) => {
      if (sortMode === 'newest_purchase') {
        const dateA = a.receipts?.purchase_date || ''
        const dateB = b.receipts?.purchase_date || ''
        return dateB.localeCompare(dateA)
      }
      return a.warranty_expires_at.localeCompare(b.warranty_expires_at)
    })

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100 pb-24 md:pb-12">
      {/* Toast Notification */}
      {toastMsg && (
        <div className="fixed bottom-5 right-5 z-50 bg-slate-900 text-white px-4 py-2.5 rounded-lg shadow-lg flex items-center gap-2 text-sm">
          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* Top Navbar */}
      <header className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-6 py-4 flex items-center justify-between sticky top-0 z-30">
        <div className="flex items-center gap-2 font-bold text-lg">
          <ShieldCheck className="w-6 h-6 text-emerald-600" />
          <span>Receipt & Warranty Vault</span>
        </div>
        <div className="flex items-center gap-3">
          <Link href="/dashboard/settings" className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 transition" title="Settings & Security"><Settings className="w-3.5 h-3.5 text-slate-600 dark:text-slate-300" /><span>Settings</span></Link>
          <span className="hidden sm:inline text-xs text-slate-500 dark:text-slate-400">{userEmail}</span>
          <button
            onClick={handleLogout}
            className="flex items-center gap-1.5 text-sm text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
          >
            <LogOut className="w-4 h-4" />
            Log out
          </button>
        </div>
      </header>

      {isOffline && (
        <div className="bg-amber-50 border-b border-amber-200 px-6 py-2 text-xs text-amber-900 flex items-center justify-center gap-2">
          <span className="inline-block w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
          <span>
            <strong>Offline mode:</strong> Viewing saved receipts &amp; warranties from your device vault.
          </span>
        </div>
      )}

      {(pendingUploads.length > 0 || syncingOfflineQueue) && (
        <div className="bg-emerald-50 border-b border-emerald-200 px-6 py-2 text-xs text-emerald-900 flex items-center justify-center gap-3 flex-wrap">
          {syncingOfflineQueue ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-700" />
              <span>
                <strong>Syncing offline captures:</strong> Uploading &amp; AI-scanning queued receipts...
              </span>
            </>
          ) : (
            <>
              <span>
                <strong>{pendingUploads.length}</strong> offline receipt
                {pendingUploads.length === 1 ? '' : 's'} queued on device
                {isOffline ? ' (will auto-upload when back online).' : '.'}
              </span>
              {!isOffline && (
                <button
                  type="button"
                  onClick={() => void syncPendingOfflineUploads()}
                  className="px-2.5 py-0.5 rounded bg-emerald-700 text-white font-medium hover:bg-emerald-800"
                >
                  Sync Now
                </button>
              )}
            </>
          )}
        </div>
      )}

      <main className="max-w-4xl mx-auto p-6 space-y-6">
        {/* Vault Space Switcher & Fiscal Period Selector Bar */}
        <section className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3 shadow-sm">
          <div className="flex items-center gap-1.5 bg-slate-100 dark:bg-slate-800 p-1 rounded-lg self-start">
            {[
              { id: 'all', label: 'All Spaces', icon: null },
              { id: 'personal', label: 'Personal', icon: User },
              { id: 'business', label: 'Business', icon: Briefcase },
            ].map((sp) => {
              const Icon = sp.icon
              const active = spaceFilter === sp.id
              return (
                <button
                  key={sp.id}
                  type="button"
                  onClick={() => setSpaceFilter(sp.id as SpaceFilter)}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 transition ${
                    active
                      ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {Icon && <Icon className="w-3.5 h-3.5 text-emerald-600" />}
                  <span>{sp.label}</span>
                </button>
              )
            })}
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <Calendar className="w-4 h-4 text-emerald-600 shrink-0" />
            <span className="text-xs font-medium text-slate-600 dark:text-slate-300">Period:</span>
            <select
              value={periodFilter}
              onChange={(e) => setPeriodFilter(e.target.value as PeriodFilter)}
              className="border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 font-medium text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            >
              {Object.entries(PERIOD_RANGES).map(([key, cfg]) => (
                <option key={key} value={key}>
                  {cfg.label}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by Nepali BS month"
              value={bsMonthFilter === 'all' ? 'all' : String(bsMonthFilter)}
              onChange={(e) =>
                setBsMonthFilter(e.target.value === 'all' ? 'all' : Number(e.target.value))
              }
              className="border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 font-medium text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            >
              <option value="all">All BS Months</option>
              {FISCAL_MONTH_OPTIONS.map((m) => (
                <option key={m.month} value={m.month}>
                  {m.label}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setShowInsights((v) => !v)}
              className="border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1"
            >
              <BarChart3 className="w-3.5 h-3.5 text-emerald-600" />
              <span>Insights</span>
              {showInsights ? (
                <ChevronUp className="w-3.5 h-3.5 text-slate-400" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
              )}
            </button>
          </div>
        </section>

        {/* Top Summary Stat Cards */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Card 1: Total Spend & Space Split */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-sm">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400 uppercase">
              Total Spend ({PERIOD_RANGES[periodFilter].shortLabel})
            </p>
            <p className="text-xl font-bold text-slate-900 dark:text-white mt-1">
              {totalSpendSummary}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {spaceFilter === 'all' ? (
                <>
                  Personal: {personalSpendSummary} • Business: {businessSpendSummary}
                </>
              ) : (
                <>
                  {uniqueScopedReceipts.length} record{uniqueScopedReceipts.length === 1 ? '' : 's'} •{' '}
                  {proofCoveragePct}% proof-backed
                </>
              )}
            </p>
          </div>

          {/* Card 2: Claimable 13% VAT & Tax Exports */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-sm flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs font-medium text-emerald-600 dark:text-emerald-400 uppercase">
                Claimable 13% VAT
              </p>
              <p className="text-xl font-bold text-slate-900 dark:text-white mt-1 truncate">
                {vatClaimableSummary}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Tax-deductible: {formatCurrencyTotals(taxRows) || 'NPR 0'}
                {reclaimableVatSummary && reclaimableVatSummary !== vatClaimableSummary
                  ? ` • All VAT: ${reclaimableVatSummary}`
                  : ''}
              </p>
            </div>
            <div className="flex flex-col gap-1.5 shrink-0">
              <button
                onClick={handleExportTaxCsv}
                title="Download PAN/VAT Tax CSV"
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1"
              >
                <Download className="w-3.5 h-3.5" />
                CSV
              </button>
              <button
                onClick={handleExportTaxZip}
                disabled={exportingZip}
                title="Download PAN/VAT CSV + All Receipt Files (ZIP)"
                className="px-2.5 py-1.5 rounded-lg bg-slate-900 dark:bg-emerald-600 text-white text-xs font-medium hover:bg-slate-800 dark:hover:bg-emerald-500 disabled:opacity-50 flex items-center gap-1"
              >
                {exportingZip ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Archive className="w-3.5 h-3.5" />
                )}
                ZIP
              </button>
            </div>
          </div>

          {/* Card 3: Reimbursements & Proof Coverage */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-sm">
            <p className="text-xs font-medium text-blue-600 dark:text-blue-400 uppercase">
              Pending Reimbursements
            </p>
            <p className="text-xl font-bold text-slate-900 dark:text-white mt-1">
              {pendingReimbSummary}
            </p>
            <div className="flex items-center gap-2 flex-wrap mt-1 text-xs text-slate-500 dark:text-slate-400">
              <button
                type="button"
                onClick={() => setStatusFilter('reimbursable')}
                className="hover:underline text-blue-600 dark:text-blue-400 font-medium"
              >
                {pendingReimbRows.length} pending
              </button>
              <span>•</span>
              <button
                type="button"
                onClick={() => setStatusFilter('no_bill')}
                className="hover:underline"
              >
                {proofCoveragePct}% with bill
                {unbilledReceiptCount > 0 ? ` (${unbilledReceiptCount} unbilled)` : ''}
              </button>
            </div>
          </div>

          {/* Card 4: Warranty Protection & Expiring Alerts */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-sm">
            <p className="text-xs font-medium text-amber-600 dark:text-amber-400 uppercase">
              Protected Value & Alerts
            </p>
            <p className="text-xl font-bold text-slate-900 dark:text-white mt-1">
              {formatCurrencyTotals(activeWarrantyRows) || 'NPR 0'}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {activeWarrantyRows.length} active
              {expiringCount > 0 ? (
                <button
                  type="button"
                  onClick={() => setStatusFilter('expiring')}
                  className="ml-1.5 font-semibold text-amber-700 dark:text-amber-400 hover:underline"
                >
                  • {expiringCount} expiring in 30d
                </button>
              ) : (
                ' • 0 expiring soon'
              )}
              {activeReturnCount > 0 ? ` • ${activeReturnCount} returnable` : ''}
            </p>
          </div>
        </section>

        {/* Business CA Audit-Readiness & IRD BS Filing Countdown Strip */}
        {(spaceFilter === 'business' || auditMetrics.checkedCount > 0) && (
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3.5 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <span
                  className={`inline-block w-2 h-2 rounded-full ${
                    auditMetrics.flaggedReceiptCount === 0 ? 'bg-emerald-500' : 'bg-amber-500'
                  }`}
                />
                <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  CA Audit Readiness ({auditMetrics.checkedCount} business/tax bill
                  {auditMetrics.checkedCount === 1 ? '' : 's'})
                </span>
                {vatFilingDeadline && (
                  <span
                    className={`px-2 py-0.5 rounded-full text-[11px] font-medium border ${
                      vatFilingDeadline.isUrgent
                        ? 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800'
                        : 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700'
                    }`}
                  >
                    Today: {vatFilingDeadline.todayBsLabel} • {vatFilingDeadline.filingPeriodLabel} return due{' '}
                    {vatFilingDeadline.dueDateBsLabel} (
                    {vatFilingDeadline.daysRemaining === 0
                      ? 'Due today'
                      : `${vatFilingDeadline.daysRemaining}d left`})
                  </span>
                )}
              </div>

              {auditMetrics.flaggedReceiptCount === 0 ? (
                <p className="text-xs text-emerald-700 dark:text-emerald-400">
                  All business/tax bills have 9-digit PANs, invoice numbers, and attached proofs.
                </p>
              ) : (
                <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                  {auditMetrics.anusuchi13VendorCount > 0 && (
                    <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-rose-50 text-rose-700 border border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800">
                      Anusuchi 13 (&gt;NPR 1L) missing PAN: {auditMetrics.anusuchi13VendorCount} vendor
                      {auditMetrics.anusuchi13VendorCount === 1 ? '' : 's'}
                    </span>
                  )}
                  {auditMetrics.missingPanCount > 0 && (
                    <span className="px-2 py-0.5 rounded text-[11px] font-medium bg-amber-50 text-amber-800 border border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800">
                      Missing 9-digit PAN: {auditMetrics.missingPanCount}
                    </span>
                  )}
                  {auditMetrics.missingInvoiceCount > 0 && (
                    <span className="px-2 py-0.5 rounded text-[11px] font-medium bg-amber-50 text-amber-800 border border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800">
                      Missing Invoice #: {auditMetrics.missingInvoiceCount}
                    </span>
                  )}
                  {auditMetrics.missingProofCount > 0 && (
                    <span className="px-2 py-0.5 rounded text-[11px] font-medium bg-amber-50 text-amber-800 border border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800">
                      Missing Proof: {auditMetrics.missingProofCount}
                    </span>
                  )}
                  {auditMetrics.duplicateBillCount > 0 && (
                    <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-rose-50 text-rose-700 border border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800">
                      Duplicate Bill #: {auditMetrics.duplicateBillCount}
                    </span>
                  )}
                </div>
              )}
            </div>

            {auditMetrics.flaggedReceiptCount > 0 && (
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    setStatusFilter(statusFilter === 'audit_issues' ? 'all' : 'audit_issues')
                  }
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                    statusFilter === 'audit_issues'
                      ? 'bg-slate-900 dark:bg-slate-700 text-white'
                      : 'bg-amber-600 text-white hover:bg-amber-500'
                  }`}
                >
                  {statusFilter === 'audit_issues'
                    ? 'Showing Flagged Bills'
                    : `Review ${auditMetrics.flaggedReceiptCount} Flagged Bill${
                        auditMetrics.flaggedReceiptCount === 1 ? '' : 's'
                      }`}
                </button>
              </div>
            )}
          </section>
        )}

        {/* Visual Financial, Category & Payment Insights Panel */}
        {showInsights && uniqueScopedReceipts.length > 0 && (
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-sm space-y-5">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <span>
                  Nepal Financial Overview ({uniqueScopedReceipts.length} record
                  {uniqueScopedReceipts.length === 1 ? '' : 's'})
                </span>
              </h2>
              <span className="text-xs text-slate-400">
                {spaceFilter === 'all'
                  ? 'All Spaces'
                  : spaceFilter === 'business'
                    ? 'Business Space'
                    : 'Personal Space'}{' '}
                • {PERIOD_RANGES[periodFilter].label}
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
                          setCategoryFilter(isSelected ? 'all' : cat.categoryKey)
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
                          setPaymentFilter(isSelected ? 'all' : pm.methodKey)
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
        )}

        {/* Upload Card */}
        <section className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <h2 className="text-lg font-semibold flex items-center gap-2">
              <Plus className="w-5 h-5 text-emerald-600" />
              Add Receipts or Tax Invoices
            </h2>
            <div className="flex items-center gap-3">
              <span className="hidden sm:inline text-xs text-slate-400">
                Auto-compressed for 4x storage • Up to 10 files
              </span>
              <button
                type="button"
                onClick={openQuickExpenseModal}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 text-white hover:bg-emerald-500 shadow-sm transition"
              >
                <Plus className="w-3.5 h-3.5" />
                Quick Expense (No Bill)
              </button>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
            <input
              ref={multiFileInputRef}
              type="file"
              multiple
              accept="image/*,application/pdf"
              onChange={(e) => handleFilesSelect(e.target.files)}
              className="block w-full text-sm text-slate-500 dark:text-slate-400 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-sm file:font-semibold file:bg-slate-100 dark:file:bg-slate-800 file:text-slate-700 dark:file:text-slate-200 hover:file:bg-slate-200 dark:hover:bg-slate-700"
            />

            <input
              ref={cameraInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={(e) => handleFilesSelect(e.target.files)}
              className="hidden"
            />

            <div className="flex gap-2 shrink-0">
              <button
                type="button"
                onClick={() => cameraInputRef.current?.click()}
                disabled={compressingFiles}
                className="border border-slate-300 text-slate-700 px-3.5 py-2 rounded-lg text-sm font-medium hover:bg-slate-100 disabled:opacity-50 flex items-center gap-1.5"
              >
                <Camera className="w-4 h-4 text-emerald-600" />
                <span>Snap Photo</span>
              </button>

              <button
                onClick={handleAnalyzeReceipts}
                disabled={selectedEntries.length === 0 || parsing || compressingFiles}
                className="bg-slate-900 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-slate-800 disabled:opacity-50 flex items-center gap-2"
              >
                {parsing || compressingFiles ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Upload className="w-4 h-4" />
                )}
                {compressingFiles
                  ? 'Optimizing...'
                  : parsing && scanProgress
                    ? `Scanning ${scanProgress.current}/${scanProgress.total}...`
                    : isOffline ? (selectedEntries.length > 1 ? `Save ${selectedEntries.length} Offline` : 'Save Offline') : selectedEntries.length > 1
                      ? `Scan ${selectedEntries.length} Receipts`
                      : 'Scan Receipt'}
              </button>
            </div>
          </div>

          {selectedEntries.length > 0 && draftQueue.length === 0 && (
            <div className="text-xs text-slate-500 flex items-center justify-between flex-wrap gap-2">
              <p className="flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-emerald-600" />
                <span>
                  Ready: {selectedEntries.length} file{selectedEntries.length === 1 ? '' : 's'} (
                  <span className="font-medium text-slate-700">
                    {selectedEntries.map((e) => e.file.name).join(', ')}
                  </span>
                  )
                </span>
              </p>
              {savedPercent > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-medium">
                  Compressed {formatFileSize(totalOriginalBytes)} â†’ {formatFileSize(totalOptimizedBytes)} (Saved {savedPercent}%)
                </span>
              )}
            </div>
          )}

          {errorMsg && (
            <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg p-3">
              {errorMsg}
            </p>
          )}

          {/* Review Extracted Data Before Saving */}
          {draft && (
            <div className="border-t pt-5 space-y-4">
              {draftQueue.length > 1 && (
                <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 px-3.5 py-2 rounded-lg text-xs font-medium flex items-center justify-between">
                  <span>
                    Batch Review: {draftQueue.length} receipts remaining in queue ({file?.name})
                  </span>
                  <button
                    type="button"
                    onClick={clearDraftQueue}
                    className="text-emerald-700 hover:underline"
                  >
                    Discard All
                  </button>
                </div>
              )}

              {duplicateWarning && (
                <div className="bg-amber-50 border border-amber-300 text-amber-900 px-4 py-3 rounded-lg text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                    <span>{duplicateWarning}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleSaveReceipt(true)}
                    disabled={saving}
                    className="bg-amber-700 text-white px-3 py-1.5 rounded-md font-medium hover:bg-amber-800 shrink-0"
                  >
                    Save Anyway
                  </button>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div className="bg-slate-100 rounded-lg border p-3 flex items-center justify-center max-h-72 overflow-hidden">
                  {localPreviewUrl ? (
                    <img
                      src={localPreviewUrl}
                      alt="Receipt preview"
                      className="max-h-64 w-auto rounded object-contain"
                    />
                  ) : (
                    <div className="text-center text-slate-500 space-y-1">
                      <FileText className="w-10 h-10 mx-auto text-slate-400" />
                      <p className="text-xs font-medium">{file?.name}</p>
                    </div>
                  )}
                </div>

                <div className="md:col-span-2 space-y-4">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <h3 className="font-medium text-xs text-slate-500 uppercase tracking-wider">
                      Verify Extracted Details & Space
                    </h3>

                    <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-lg text-xs">
                      <button
                        type="button"
                        onClick={() => updateCurrentDraft({ ...draft, vault_space: 'personal' })}
                        className={`px-2.5 py-1 rounded-md font-medium flex items-center gap-1 ${
                          (draft.vault_space || 'personal') === 'personal'
                            ? 'bg-white text-slate-900 shadow-sm'
                            : 'text-slate-600'
                        }`}
                      >
                        <User className="w-3 h-3" />
                        Personal
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          updateCurrentDraft({
                            ...draft,
                            vault_space: 'business',
                            is_tax_deductible: true,
                          })
                        }
                        className={`px-2.5 py-1 rounded-md font-medium flex items-center gap-1 ${
                          draft.vault_space === 'business'
                            ? 'bg-white text-slate-900 shadow-sm'
                            : 'text-slate-600'
                        }`}
                      >
                        <Briefcase className="w-3 h-3" />
                        Business
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs text-slate-500">Store / Seller Name</label>
                      <input
                        value={draft.merchant_name}
                        onChange={(e) =>
                          updateCurrentDraft({ ...draft, merchant_name: e.target.value })
                        }
                        className="w-full border rounded-lg px-3 py-1.5 text-sm"
                      />
                    </div>
                    <div>
                      <label className="text-xs text-slate-500">Category</label>
                      <input
                        placeholder="e.g. Electronics, Appliances, Tuition"
                        value={draft.category || 'General'}
                        onChange={(e) =>
                          updateCurrentDraft({ ...draft, category: e.target.value })
                        }
                        className="w-full border rounded-lg px-3 py-1.5 text-sm"
                      />
                      <div className="flex flex-wrap gap-1 mt-1.5">
                        {CATEGORY_PRESETS.map((cat) => (
                          <button
                            key={cat}
                            type="button"
                            onClick={() => updateCurrentDraft({ ...draft, category: cat })}
                            className={`px-2 py-0.5 rounded text-[10px] font-medium border transition ${
                              (draft.category || 'General') === cat
                                ? 'bg-emerald-600 text-white border-emerald-600'
                                : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                            }`}
                          >
                            {cat}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div>
                      <label className="text-xs text-slate-500">
                        Seller PAN / VAT No. (9 digits)
                      </label>
                      <input
                        placeholder="e.g. 601234567"
                        value={draft.seller_pan_vat || ''}
                        onChange={(e) =>
                          updateCurrentDraft({ ...draft, seller_pan_vat: e.target.value })
                        }
                        className="w-full border rounded-lg px-3 py-1.5 text-sm"
                      />
                    </div>
                    <div>
                      <label className="text-xs text-slate-500">Invoice / Bill No.</label>
                      <input
                        placeholder="e.g. TI-2083-0041"
                        value={draft.invoice_number || ''}
                        onChange={(e) =>
                          updateCurrentDraft({ ...draft, invoice_number: e.target.value })
                        }
                        className="w-full border rounded-lg px-3 py-1.5 text-sm"
                      />
                    </div>
                    <div>
                      <label className="text-xs text-slate-500">Purchase Date (AD)</label>
                      <input
                        type="date"
                        value={draft.purchase_date}
                        onChange={(e) =>
                          updateCurrentDraft({ ...draft, purchase_date: e.target.value })
                        }
                        className="w-full border rounded-lg px-3 py-1.5 text-sm"
                      />
                    </div>
                    <div>
                      <label className="text-xs text-slate-500">
                        Taxable Subtotal ({draft.currency || 'NPR'})
                      </label>
                      <input
                        type="number"
                        min={0}
                        step="any"
                        placeholder="0"
                        value={draft.taxable_amount === 0 ? '' : draft.taxable_amount ?? ''}
                        onChange={(e) => {
                          const taxable = e.target.value === '' ? 0 : Number(e.target.value)
                          const vat = Number(draft.vat_amount || 0)
                          updateCurrentDraft({
                            ...draft,
                            taxable_amount: taxable,
                            total_amount: Number((taxable + vat).toFixed(2)),
                          })
                        }}
                        className="w-full border rounded-lg px-3 py-1.5 text-sm"
                      />
                    </div>
                    <div>
                      <div className="flex items-center justify-between">
                        <label className="text-xs text-slate-500">
                          VAT Amount ({draft.currency || 'NPR'})
                        </label>
                        <button
                          type="button"
                          onClick={() => {
                            const taxable = Number(draft.taxable_amount || 0)
                            const vat13 = Number((taxable * 0.13).toFixed(2))
                            updateCurrentDraft({
                              ...draft,
                              vat_amount: vat13,
                              total_amount: Number((taxable + vat13).toFixed(2)),
                            })
                          }}
                          className="text-[11px] text-blue-600 hover:underline font-medium"
                        >
                          Calc 13%
                        </button>
                      </div>
                      <input
                        type="number"
                        min={0}
                        step="any"
                        placeholder="0"
                        value={draft.vat_amount === 0 ? '' : draft.vat_amount ?? ''}
                        onChange={(e) => {
                          const vat = e.target.value === '' ? 0 : Number(e.target.value)
                          const taxable = Number(draft.taxable_amount || 0)
                          updateCurrentDraft({
                            ...draft,
                            vat_amount: vat,
                            total_amount: Number((taxable + vat).toFixed(2)),
                          })
                        }}
                        className="w-full border rounded-lg px-3 py-1.5 text-sm"
                      />
                    </div>
                    <div>
                      <label className="text-xs text-slate-500">
                        Grand Total ({draft.currency || 'NPR'})
                      </label>
                      <input
                        type="number"
                        min={0}
                        step="any"
                        placeholder="0"
                        value={draft.total_amount === 0 ? '' : draft.total_amount}
                        onChange={(e) => {
                          const raw = e.target.value
                          updateCurrentDraft({
                            ...draft,
                            total_amount: raw === '' ? 0 : Number(raw),
                          })
                        }}
                        className="w-full border rounded-lg px-3 py-1.5 text-sm font-semibold"
                      />
                    </div>
                  </div>

                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <label className="text-xs text-slate-500">
                        Detected Items, Warranty (Months) & Return Window (Days)
                      </label>
                      <button
                        type="button"
                        onClick={() =>
                          updateCurrentDraft({
                            ...draft,
                            items: [
                              ...draft.items,
                              {
                                item_name: '',
                                estimated_warranty_months: 12,
                                return_window_days: 0,
                                notes: '',
                              },
                            ],
                          })
                        }
                        className="text-xs text-emerald-600 hover:text-emerald-700 font-medium"
                      >
                        + Add Item
                      </button>
                    </div>

                    {draft.items.map((item, idx) => (
                      <div key={idx} className="space-y-1.5 bg-slate-50 p-2.5 rounded-lg border">
                        <div className="flex gap-2 items-center flex-wrap sm:flex-nowrap">
                          <input
                            placeholder="Item name"
                            value={item.item_name}
                            onChange={(e) => {
                              const updated = [...draft.items]
                              updated[idx] = { ...updated[idx], item_name: e.target.value }
                              updateCurrentDraft({ ...draft, items: updated })
                            }}
                            className="flex-1 min-w-[140px] bg-white border rounded-lg px-3 py-1.5 text-sm"
                          />
                          <div className="flex items-center gap-1.5">
                            <input
                              type="number"
                              min={0}
                              placeholder="0"
                              title="Warranty Months"
                              value={
                                item.estimated_warranty_months === 0
                                  ? ''
                                  : item.estimated_warranty_months
                              }
                              onChange={(e) => {
                                const raw = e.target.value
                                const updated = [...draft.items]
                                updated[idx] = {
                                  ...updated[idx],
                                  estimated_warranty_months: raw === '' ? 0 : Number(raw),
                                }
                                updateCurrentDraft({ ...draft, items: updated })
                              }}
                              className="w-16 bg-white border rounded-lg px-2.5 py-1.5 text-sm"
                            />
                            <span className="text-[11px] text-slate-500">mo</span>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <input
                              type="number"
                              min={0}
                              placeholder="0"
                              title="Store Return Window (Days)"
                              value={
                                !item.return_window_days || item.return_window_days === 0
                                  ? ''
                                  : item.return_window_days
                              }
                              onChange={(e) => {
                                const raw = e.target.value
                                const updated = [...draft.items]
                                updated[idx] = {
                                  ...updated[idx],
                                  return_window_days: raw === '' ? 0 : Number(raw),
                                }
                                updateCurrentDraft({ ...draft, items: updated })
                              }}
                              className="w-16 bg-white border rounded-lg px-2.5 py-1.5 text-sm"
                            />
                            <span className="text-[11px] text-slate-500">ret d</span>
                          </div>
                          {draft.items.length > 1 && (
                            <button
                              type="button"
                              onClick={() =>
                                updateCurrentDraft({
                                  ...draft,
                                  items: draft.items.filter((_, i) => i !== idx),
                                })
                              }
                              className="p-1.5 text-slate-400 hover:text-red-600"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                        <input
                          placeholder="Optional service center phone, claim terms, or notes..."
                          value={item.notes || ''}
                          onChange={(e) => {
                            const updated = [...draft.items]
                            updated[idx] = { ...updated[idx], notes: e.target.value }
                            updateCurrentDraft({ ...draft, items: updated })
                          }}
                          className="w-full bg-white border rounded-lg px-3 py-1 text-xs text-slate-600"
                        />
                      </div>
                    ))}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    <div>
                      <label className="text-xs text-slate-500">Expense Category</label>
                      <select
                        value={normalizeCategory(draft.category)}
                        onChange={(e) =>
                          updateCurrentDraft({ ...draft, category: e.target.value })
                        }
                        className="w-full border rounded-lg px-3 py-1.5 text-sm bg-white mt-1"
                      >
                        {EXPENSE_CATEGORIES.map((cat) => (
                          <option key={cat.value} value={cat.value}>
                            {cat.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="text-xs text-slate-500">Paid Via</label>
                      <select
                        value={normalizePaymentMethod(draft.payment_method)}
                        onChange={(e) =>
                          updateCurrentDraft({
                            ...draft,
                            payment_method: e.target.value as PaymentMethod,
                          })
                        }
                        className="w-full border rounded-lg px-3 py-1.5 text-sm bg-white mt-1"
                      >
                        {PAYMENT_METHODS.map((pm) => (
                          <option key={pm.value} value={pm.value}>
                            {pm.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <label className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(draft.is_tax_deductible)}
                      onChange={(e) =>
                        updateCurrentDraft({ ...draft, is_tax_deductible: e.target.checked })
                      }
                      className="rounded border-slate-300"
                    />
                    Mark as business / PAN-VAT tax-deductible expense
                  </label>

                  <div className="flex gap-2 flex-wrap">
                    <button
                      onClick={() => handleSaveReceipt(false)}
                      disabled={saving}
                      className="bg-emerald-600 text-white px-5 py-2 rounded-lg text-sm font-medium hover:bg-emerald-700 disabled:opacity-50"
                    >
                      {saving
                        ? 'Saving to Vault...'
                        : draftQueue.length > 1
                          ? 'Save & Next Receipt'
                          : 'Confirm & Save to Vault'}
                    </button>
                    <button
                      type="button"
                      onClick={advanceDraftQueue}
                      className="px-4 py-2 rounded-lg text-sm text-slate-600 hover:bg-slate-100"
                    >
                      {draftQueue.length > 1 ? 'Skip This One' : 'Cancel'}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </section>

        {/* Saved Items List */}
        <section className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 flex-wrap">
              <h2 className="text-lg font-semibold">
                Your Protected Vault ({filteredWarranties.length})
              </h2>
              {filteredWarranties.length > 0 && (
                <button
                  type="button"
                  onClick={handleExportFilteredCsv}
                  title="Export currently filtered expense ledger to CSV"
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                >
                  <Download className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  Export CSV
                </button>
              )}
            </div>

            <div className="flex flex-col sm:flex-row flex-wrap gap-2 w-full sm:w-auto">
              <div className="relative flex-1 sm:w-60">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  placeholder="Search merchant, item, eSewa, PAN..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg pl-9 pr-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <select
                aria-label="Filter by category"
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value as 'all' | ExpenseCategory)}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none"
              >
                <option value="all">All Categories</option>
                {EXPENSE_CATEGORIES.map((cat) => (
                  <option key={cat.value} value={cat.value}>
                    {cat.label}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter by payment method"
                value={paymentFilter}
                onChange={(e) => setPaymentFilter(e.target.value as 'all' | PaymentMethod)}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none"
              >
                <option value="all">All Payments</option>
                {PAYMENT_METHODS.map((pm) => (
                  <option key={pm.value} value={pm.value}>
                    {pm.label}
                  </option>
                ))}
              </select>

              <div className="flex items-center gap-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-xs">
                <ArrowUpDown className="w-3.5 h-3.5 text-slate-400" />
                <select
                  value={sortMode}
                  onChange={(e) => setSortMode(e.target.value as SortMode)}
                  className="bg-transparent font-medium text-slate-700 dark:text-slate-200 focus:outline-none"
                >
                  <option value="newest_purchase">Newest Purchase</option>
                  <option value="expiring_soon">Expiring Soonest</option>
                </select>
              </div>
            </div>
          </div>

          {/* Filter Pills */}
          <div className="flex flex-wrap items-center gap-2">
            {[
              { id: 'all', label: 'All' },
              ...(auditMetrics.flaggedReceiptCount > 0
                ? [
                    {
                      id: 'audit_issues' as const,
                      label: `Needs Fix (${auditMetrics.flaggedReceiptCount})`,
                    },
                  ]
                : []),
              {
                id: 'vat_invoices',
                label: `VAT Invoices${vatInvoiceCount > 0 ? ` (${vatInvoiceCount})` : ''}`,
              },
              {
                id: 'no_bill',
                label: `Unbilled${noBillCount > 0 ? ` (${noBillCount})` : ''}`,
              },
              {
                id: 'reimbursable',
                label: `Reimbursable${reimbursableCount > 0 ? ` (${reimbursableCount})` : ''}`,
              },
              { id: 'tax', label: 'Tax Deductible' },
              {
                id: 'returnable',
                label: `Return Window${activeReturnCount > 0 ? ` (${activeReturnCount})` : ''}`,
              },
              { id: 'active', label: 'Active Warranty' },
              { id: 'expiring', label: 'Expiring Soon' },
              { id: 'expired', label: 'Expired' },
              { id: 'receipt_only', label: 'Receipt Only' },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setStatusFilter(tab.id as typeof statusFilter)}
                className={`px-3 py-1 rounded-full text-xs font-medium transition ${
                  statusFilter === tab.id
                    ? 'bg-slate-900 dark:bg-emerald-600 text-white'
                    : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {tab.label}
              </button>
            ))}

            {(statusFilter !== 'all' ||
              categoryFilter !== 'all' ||
              paymentFilter !== 'all' ||
              searchQuery.trim() !== '') && (
              <button
                type="button"
                onClick={() => {
                  setStatusFilter('all')
                  setCategoryFilter('all')
                  setPaymentFilter('all')
                  setSearchQuery('')
                }}
                className="px-2.5 py-1 rounded-full text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition"
              >
                Clear filters
              </button>
            )}
          </div>

          {loadingList ? (
            <p className="text-sm text-slate-500">Loading your vault...</p>
          ) : filteredWarranties.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center text-slate-500 dark:text-slate-400 text-sm">
              No matching records found for {PERIOD_RANGES[periodFilter].label}.
            </div>
          ) : (
            <div className="grid gap-3">
              {filteredWarranties.map((w) => {
                const hasWarranty = w.warranty_months > 0
                const daysLeft = getDaysRemaining(w.warranty_expires_at)
                const isExpired = hasWarranty && daysLeft < 0
                const isExpiringSoon = hasWarranty && daysLeft >= 0 && daysLeft <= 30
                const returnDaysLeft = w.return_expires_at
                  ? getDaysRemaining(w.return_expires_at)
                  : null
                const hasActiveReturn = returnDaysLeft !== null && returnDaysLeft >= 0
                const isTax = Boolean(w.receipts?.is_tax_deductible)
                const space = w.receipts?.vault_space || 'personal'
                const categoryMeta = getCategoryMeta(w.receipts?.category)
                const paymentMeta = getPaymentMethodMeta(w.receipts?.payment_method)
                const billType = resolveRowBillType(w)
                const billTypeMeta = getBillTypeMeta(billType)
                const isVatClaimable =
                  Boolean(w.receipts?.is_vat_claimable) ||
                  (detectNepalVatBracket(w) === '13%' &&
                    computeIsVatClaimable({
                      vaultSpace: space,
                      sellerPanVat: w.receipts?.seller_pan_vat,
                      vatAmount: w.receipts?.vat_amount,
                    }))
                const rowAuditIssues = auditIssuesByReceiptId.get(w.receipt_id) || []
                const isReimbursable = Boolean(w.receipts?.is_reimbursable)
                const isReimbursed = Boolean(w.receipts?.reimbursed_at)

                return (
                  <div
                    key={w.id}
                    className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <h3 className="font-semibold text-slate-900 dark:text-slate-100 mr-1">
                          {w.item_name}
                        </h3>
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] font-medium border ${
                            space === 'business'
                              ? 'bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/50 dark:text-purple-300 dark:border-purple-800'
                              : 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700'
                          }`}
                        >
                          {space === 'business' ? 'Business' : 'Personal'}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] font-medium ${categoryMeta.badgeClass}`}
                        >
                          {categoryMeta.label}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] font-medium ${paymentMeta.badgeClass}`}
                        >
                          {paymentMeta.label}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] font-medium ${billTypeMeta.badgeClass}`}
                        >
                          {billTypeMeta.label}
                        </span>
                        {isVatClaimable && (
                          <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-emerald-100 text-emerald-800 border border-emerald-300 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800">
                            VAT Claimable
                          </span>
                        )}
                        {isReimbursable && (
                          <button
                            type="button"
                            onClick={() => handleToggleReimbursed(w)}
                            disabled={togglingReimbReceiptId === w.receipt_id}
                            title={
                              isReimbursed
                                ? 'Reimbursed — click to mark pending'
                                : 'Pending reimbursement — click to mark reimbursed'
                            }
                            className={`px-2 py-0.5 rounded text-[11px] font-medium border transition ${
                              isReimbursed
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-300 hover:bg-emerald-100 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800'
                                : 'bg-amber-50 text-amber-800 border-amber-300 hover:bg-amber-100 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800'
                            }`}
                          >
                            {isReimbursed ? 'Reimbursed ✓' : 'Reimbursable'}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleToggleTaxStatus(w)}
                          disabled={togglingTaxReceiptId === w.receipt_id}
                          title="Click to toggle Tax-Deductible status"
                          className={`px-2 py-0.5 rounded text-[11px] font-medium border transition ${
                            isTax
                              ? 'bg-blue-50 text-blue-700 border-blue-200 hover:bg-blue-100 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800'
                              : 'bg-slate-50 text-slate-500 border-slate-200 hover:bg-slate-100 hover:text-slate-800 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700'
                          }`}
                        >
                          {isTax ? 'Tax Deductible' : '+ Tax'}
                        </button>
                        {w.receipts?.seller_pan_vat && (
                          <span className="px-2 py-0.5 rounded text-[11px] font-medium bg-slate-100 text-slate-700 border border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700">
                            PAN/VAT: {w.receipts.seller_pan_vat}
                          </span>
                        )}
                        {rowAuditIssues.map((issue) => (
                          <span
                            key={issue}
                            className="px-2 py-0.5 rounded text-[11px] font-medium bg-amber-50 text-amber-800 border border-amber-300 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800"
                          >
                            {issue}
                          </span>
                        ))}
                      </div>
                      <p className="text-xs text-slate-500">
                        {w.receipts?.merchant_name} • Purchased {w.receipts?.purchase_date}
                        {formatBsShort(w.receipts?.purchase_date)
                          ? ` (${formatBsShort(w.receipts?.purchase_date)} BS)`
                          : ''}
                        {w.receipts?.invoice_number ? ` • Bill #${w.receipts.invoice_number}` : ''}
                        {w.receipts?.total_amount
                          ? ` • ${w.receipts.currency} ${w.receipts.total_amount}`
                          : ''}
                        {Number(w.receipts?.vat_amount || 0) > 0
                          ? ` (incl. VAT ${w.receipts?.vat_amount})`
                          : ''}
                        {hasWarranty ? ` • ${w.warranty_months} mo warranty` : ''}
                        {w.serial_number ? ` • S/N: ${w.serial_number}` : ''}
                      </p>
                      {w.notes && (() => {
                        const phone = extractPhoneFromNotes(w.notes)
                        return (
                          <div className="mt-1 flex flex-wrap items-center gap-1.5">
                            <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200/80 rounded px-2.5 py-1 inline-block">
                              Note: {w.notes}
                            </p>
                            {phone && (
                              <a
                                href={`tel:${phone.replace(/[^\d+]/g, '')}`}
                                title={`Call ${phone}`}
                                className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded px-2 py-1 transition"
                              >
                                <Phone className="w-3 h-3" />
                                Call {phone}
                              </a>
                            )}
                          </div>
                        )
                      })()}
                    </div>

                    <div className="flex items-center gap-1.5 flex-wrap">
                      {hasActiveReturn && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-indigo-100 text-indigo-800">
                          <RotateCcw className="w-3.5 h-3.5" />
                          Return: {returnDaysLeft}d left ({w.return_expires_at})
                        </span>
                      )}

                      {!hasWarranty ? (
                        !hasActiveReturn && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-slate-100 text-slate-600">
                            <Receipt className="w-3.5 h-3.5" />
                            Receipt Only
                          </span>
                        )
                      ) : isExpired ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-slate-100 text-slate-600">
                          <Clock className="w-3.5 h-3.5" />
                          Expired ({w.warranty_expires_at})
                        </span>
                      ) : isExpiringSoon ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-amber-100 text-amber-800">
                          <AlertTriangle className="w-3.5 h-3.5" />
                          {daysLeft}d left ({w.warranty_expires_at})
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-emerald-100 text-emerald-800">
                          <ShieldCheck className="w-3.5 h-3.5" />
                          {daysLeft}d left ({w.warranty_expires_at})
                        </span>
                      )}

                      {((hasWarranty && !isExpired) || hasActiveReturn) && (
                        <button
                          onClick={() => handleDownloadCalendarReminder(w)}
                          title="Add Return/Warranty Reminder to Calendar (.ics)"
                          className="p-1.5 text-slate-500 hover:text-emerald-700 hover:bg-emerald-50 rounded-lg border"
                        >
                          <CalendarPlus className="w-4 h-4" />
                        </button>
                      )}

                      {hasWarranty && (
                        <button
                          onClick={() => handleDownloadClaimPacket(w)}
                          disabled={downloadingClaimId === w.id}
                          title="Download Warranty Claim Packet (ZIP)"
                          className="p-1.5 text-slate-500 hover:text-blue-700 hover:bg-blue-50 rounded-lg border disabled:opacity-50"
                        >
                          {downloadingClaimId === w.id ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <FileCheck2 className="w-4 h-4" />
                          )}
                        </button>
                      )}

                      {!w.receipts?.file_path && (
                        <button
                          type="button"
                          onClick={() => handleTriggerAttachProof(w)}
                          disabled={attachingProofReceiptId === w.receipt_id}
                          title="Attach Bill Photo or PDF Proof"
                          className="inline-flex items-center gap-1 px-2 py-1.5 text-xs font-semibold text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50 hover:bg-amber-100 dark:hover:bg-amber-900/60 rounded-lg border border-amber-300 dark:border-amber-800 disabled:opacity-50 transition"
                        >
                          {attachingProofReceiptId === w.receipt_id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Paperclip className="w-3.5 h-3.5" />
                          )}
                          <span>Attach Proof</span>
                        </button>
                      )}

                      <button
                        onClick={() => openEditModal(w)}
                        title="Edit Item, Category & Tax Details"
                        className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>

                      {w.receipts?.file_path && (
                        <button
                          onClick={() => handleCopyProofLink(w)}
                          disabled={sharingItemId === w.id}
                          title="Copy 7-Day Shareable Proof Link (WhatsApp / Viber)"
                          className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-emerald-700 dark:hover:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-50"
                        >
                          {sharingItemId === w.id ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <Share2 className="w-4 h-4" />
                          )}
                        </button>
                      )}

                      {w.receipts?.file_path && (
                        <button
                          onClick={() => handleViewReceipt(w.receipts?.file_path, w.item_name)}
                          disabled={loadingPreview}
                          title="View Original Receipt"
                          className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                      )}

                      <button
                        onClick={() => handleDuplicateItem(w)}
                        disabled={duplicatingId === w.id}
                        title="Duplicate Item (for repeat/bulk units)"
                        className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-50"
                      >
                        <Copy className="w-4 h-4" />
                      </button>

                      <button
                        onClick={() => handleDeleteItem(w)}
                        title="Delete Item"
                        className="p-1.5 text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg border border-slate-200 dark:border-slate-700"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </section>
      </main>

      {/* Hidden file input for 1-click Attach Proof on unbilled records */}
      <input
        ref={attachProofInputRef}
        type="file"
        accept="image/*,application/pdf"
        onChange={handleAttachProofFileChange}
        className="hidden"
      />

      {/* Edit Saved Item Modal */}
      {editingItem && (
        <div
          onClick={() => setEditingItem(null)}
          className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleUpdateSavedItem}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-md w-full overflow-hidden shadow-xl max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100">
              <h3 className="font-semibold text-sm flex items-center gap-2">
                <Pencil className="w-4 h-4 text-emerald-600" />
                Edit Vault Item, Category & Tax Info
              </h3>
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-3.5 text-sm">
              <div>
                <label className="text-xs font-medium text-slate-600 dark:text-slate-300">Vault Space</label>
                <div className="grid grid-cols-2 gap-2 mt-1">
                  <button
                    type="button"
                    onClick={() => setEditingItem({ ...editingItem, vault_space: 'personal' })}
                    className={`py-1.5 px-3 rounded-lg border text-xs font-medium flex items-center justify-center gap-1.5 ${
                      editingItem.vault_space === 'personal'
                        ? 'bg-slate-900 dark:bg-emerald-600 text-white border-slate-900 dark:border-emerald-600'
                        : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700'
                    }`}
                  >
                    <User className="w-3.5 h-3.5" />
                    Personal
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingItem({ ...editingItem, vault_space: 'business' })}
                    className={`py-1.5 px-3 rounded-lg border text-xs font-medium flex items-center justify-center gap-1.5 ${
                      editingItem.vault_space === 'business'
                        ? 'bg-slate-900 dark:bg-emerald-600 text-white border-slate-900 dark:border-emerald-600'
                        : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700'
                    }`}
                  >
                    <Briefcase className="w-3.5 h-3.5" />
                    Business
                  </button>
                </div>
              </div>

              <div>
                <label className="text-xs font-medium text-slate-600 dark:text-slate-300">Item Name</label>
                <input
                  required
                  value={editingItem.item_name}
                  onChange={(e) => setEditingItem({ ...editingItem, item_name: e.target.value })}
                  className="w-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 rounded-lg px-3 py-1.5 mt-1"
                />
              </div>

              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-medium text-slate-400 mr-1">
                    Quick Coverage Presets:
                  </span>
                  {WARRANTY_PRESETS.map((preset) => {
                    const active =
                      editingItem.warranty_months === preset.months &&
                      editingItem.return_window_days === preset.returnDays
                    return (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() =>
                          setEditingItem({
                            ...editingItem,
                            warranty_months: preset.months,
                            return_window_days: preset.returnDays,
                          })
                        }
                        className={`px-2 py-0.5 rounded-full text-[11px] font-medium border transition ${
                          active
                            ? 'bg-slate-900 dark:bg-emerald-600 text-white border-slate-900 dark:border-emerald-600'
                            : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
                        }`}
                      >
                        {preset.label}
                      </button>
                    )
                  })}
                </div>

                <div className="grid grid-cols-3 gap-2.5">
                  <div>
                    <label className="text-xs font-medium text-slate-600 dark:text-slate-300">Warranty (Mo)</label>
                    <input
                      type="number"
                      min={0}
                      value={editingItem.warranty_months}
                      onChange={(e) =>
                        setEditingItem({
                          ...editingItem,
                          warranty_months: Number(e.target.value || 0),
                        })
                      }
                      className="w-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 rounded-lg px-3 py-1.5 mt-1"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-slate-600 dark:text-slate-300">Return (Days)</label>
                    <input
                      type="number"
                      min={0}
                      value={editingItem.return_window_days}
                      onChange={(e) =>
                        setEditingItem({
                          ...editingItem,
                          return_window_days: Number(e.target.value || 0),
                        })
                      }
                      className="w-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 rounded-lg px-3 py-1.5 mt-1"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-slate-600 dark:text-slate-300">Serial No.</label>
                    <input
                      placeholder="Optional"
                      value={editingItem.serial_number}
                      onChange={(e) =>
                        setEditingItem({ ...editingItem, serial_number: e.target.value })
                      }
                      className="w-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 rounded-lg px-3 py-1.5 mt-1"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  Service Center / Claim Notes
                </label>
                <textarea
                  rows={2}
                  placeholder="e.g. Authorized service center phone, claim ticket ID, or coverage terms..."
                  value={editingItem.notes}
                  onChange={(e) => setEditingItem({ ...editingItem, notes: e.target.value })}
                  className="w-full border rounded-lg px-3 py-1.5 mt-1 text-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-300">Store / Seller Name</label>
                  <input
                    required
                    value={editingItem.merchant_name}
                    onChange={(e) =>
                      setEditingItem({ ...editingItem, merchant_name: e.target.value })
                    }
                    className="w-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 rounded-lg px-3 py-1.5 mt-1"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-300">Category</label>
                  <select
                    value={normalizeCategory(editingItem.category)}
                    onChange={(e) => setEditingItem({ ...editingItem, category: e.target.value })}
                    className="w-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 rounded-lg px-3 py-1.5 mt-1"
                  >
                    {EXPENSE_CATEGORIES.map((cat) => (
                      <option key={cat.value} value={cat.value}>
                        {cat.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="text-xs font-medium text-slate-600 dark:text-slate-300">Paid Via</label>
                <div className="flex flex-wrap gap-1.5 mt-1.5">
                  {PAYMENT_METHODS.map((pm) => {
                    const active = normalizePaymentMethod(editingItem.payment_method) === pm.value
                    return (
                      <button
                        key={pm.value}
                        type="button"
                        onClick={() =>
                          setEditingItem({ ...editingItem, payment_method: pm.value })
                        }
                        className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition ${
                          active
                            ? 'bg-emerald-600 text-white border-emerald-600'
                            : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
                        }`}
                      >
                        {pm.label}
                      </button>
                    )
                  })}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-300">Seller PAN / VAT No.</label>
                  <input
                    placeholder="9-digit PAN/VAT"
                    value={editingItem.seller_pan_vat}
                    onChange={(e) =>
                      setEditingItem({ ...editingItem, seller_pan_vat: e.target.value })
                    }
                    className="w-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 rounded-lg px-3 py-1.5 mt-1"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-300">Invoice / Bill No.</label>
                  <input
                    placeholder="Optional"
                    value={editingItem.invoice_number}
                    onChange={(e) =>
                      setEditingItem({ ...editingItem, invoice_number: e.target.value })
                    }
                    className="w-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 rounded-lg px-3 py-1.5 mt-1"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-300">Purchase Date (AD)</label>
                  <input
                    type="date"
                    required
                    value={editingItem.purchase_date}
                    onChange={(e) =>
                      setEditingItem({ ...editingItem, purchase_date: e.target.value })
                    }
                    className="w-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 rounded-lg px-3 py-1.5 mt-1"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                    Taxable ({editingItem.currency})
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="any"
                    value={editingItem.taxable_amount}
                    onChange={(e) => {
                      const taxable = Number(e.target.value || 0)
                      setEditingItem({
                        ...editingItem,
                        taxable_amount: taxable,
                        total_amount: Number((taxable + editingItem.vat_amount).toFixed(2)),
                      })
                    }}
                    className="w-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 rounded-lg px-3 py-1.5 mt-1"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                      VAT ({editingItem.currency})
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        const vat13 = Number((editingItem.taxable_amount * 0.13).toFixed(2))
                        setEditingItem({
                          ...editingItem,
                          vat_amount: vat13,
                          total_amount: Number((editingItem.taxable_amount + vat13).toFixed(2)),
                        })
                      }}
                      className="text-[11px] text-blue-600 hover:underline font-medium"
                    >
                      Calc 13%
                    </button>
                  </div>
                  <input
                    type="number"
                    min={0}
                    step="any"
                    value={editingItem.vat_amount}
                    onChange={(e) => {
                      const vat = Number(e.target.value || 0)
                      setEditingItem({
                        ...editingItem,
                        vat_amount: vat,
                        total_amount: Number((editingItem.taxable_amount + vat).toFixed(2)),
                      })
                    }}
                    className="w-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 rounded-lg px-3 py-1.5 mt-1"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                    Grand Total ({editingItem.currency})
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="any"
                    value={editingItem.total_amount}
                    onChange={(e) =>
                      setEditingItem({
                        ...editingItem,
                        total_amount: Number(e.target.value || 0),
                      })
                    }
                    className="w-full border rounded-lg px-3 py-1.5 mt-1 font-semibold"
                  />
                </div>
              </div>

              <div className="space-y-2 pt-1">
                <label className="flex items-center gap-2 text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editingItem.is_tax_deductible}
                    onChange={(e) =>
                      setEditingItem({ ...editingItem, is_tax_deductible: e.target.checked })
                    }
                    className="rounded border-slate-300"
                  />
                  Mark as business / PAN-VAT tax-deductible expense
                </label>
                <label className="flex items-center gap-2 text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editingItem.is_reimbursable}
                    onChange={(e) =>
                      setEditingItem({ ...editingItem, is_reimbursable: e.target.checked })
                    }
                    className="rounded border-slate-300"
                  />
                  Mark as reimbursable expense
                </label>
              </div>
            </div>

            <div className="px-5 py-3 bg-slate-50 border-t flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={handleAddSiblingItem}
                disabled={addingSiblingItem || updatingItem}
                title="Add another product covered under this same receipt"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-white text-slate-700 border border-slate-300 hover:bg-slate-100 disabled:opacity-50"
              >
                <Layers className="w-3.5 h-3.5 text-emerald-600" />
                {addingSiblingItem ? 'Adding...' : '+ Add Item to Bill'}
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setEditingItem(null)}
                  className="px-4 py-1.5 rounded-lg text-sm text-slate-600 hover:bg-slate-200"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={updatingItem}
                  className="bg-emerald-600 text-white px-4 py-1.5 rounded-lg text-sm font-medium hover:bg-emerald-700 disabled:opacity-50"
                >
                  {updatingItem ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* 5-Second Quick Expense Modal (No Receipt Required) */}
      <QuickExpenseModal
        open={quickExpenseOpen}
        defaultSpace={spaceFilter === 'business' ? 'business' : 'personal'}
        defaultCurrency="NPR"
        saving={savingQuickExpense}
        onClose={() => setQuickExpenseOpen(false)}
        onSubmit={handleSaveQuickExpense}
      />

      {/* Receipt Image / PDF Preview Modal */}
      {previewUrl && (
        <div
          onClick={closePreview}
          className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-xl max-w-2xl w-full overflow-hidden shadow-xl"
          >
            <div className="flex items-center justify-between px-4 py-3 border-b">
              <div className="flex items-center gap-2 font-medium text-sm">
                <Receipt className="w-4 h-4 text-emerald-600" />
                <span>{previewTitle}</span>
              </div>
              <button
                onClick={closePreview}
                className="p-1 text-slate-400 hover:text-slate-700 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 bg-slate-100 dark:bg-slate-200 flex justify-center max-h-[80vh] overflow-auto">
              {previewIsPdf ? (
                <iframe src={previewUrl} className="w-full h-[70vh] rounded border bg-white" />
              ) : (
                <img
                  src={previewUrl}
                  alt={previewTitle}
                  className="max-w-full h-auto rounded-lg shadow-sm"
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
