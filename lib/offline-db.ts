const DB_NAME = 'rv-offline-vault'
const DB_VERSION = 2
const WARRANTIES_STORE = 'warranties'
const MEDIA_INDEX_STORE = 'media_index'
const PENDING_UPLOADS_STORE = 'pending_uploads'
const MEDIA_CACHE_NAME = 'rv-media-cache-v1'
const MAX_MEDIA_CACHE_BYTES = 50 * 1024 * 1024 // 50 MB ceiling

interface WarrantyCacheRecord<T> { userId: string; updatedAt: number; rows: T[] }
interface MediaIndexEntry { filePath: string; size: number; lastAccessed: number }
export interface PendingOfflineUpload {
  id: string
  userId: string
  fileName: string
  mimeType: string
  blob: Blob
  vaultSpace: 'personal' | 'business'
  createdAt: number
}

function openVaultDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) return Promise.resolve(null)
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(DB_NAME, DB_VERSION)
      req.onupgradeneeded = () => {
        const db = req.result
        if (!db.objectStoreNames.contains(WARRANTIES_STORE)) db.createObjectStore(WARRANTIES_STORE, { keyPath: 'userId' })
        if (!db.objectStoreNames.contains(MEDIA_INDEX_STORE)) db.createObjectStore(MEDIA_INDEX_STORE, { keyPath: 'filePath' })
        if (!db.objectStoreNames.contains(PENDING_UPLOADS_STORE)) db.createObjectStore(PENDING_UPLOADS_STORE, { keyPath: 'id' })
      }
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => resolve(null)
    } catch { resolve(null) }
  })
}

export async function saveCachedWarranties<T>(userId: string, rows: T[]): Promise<void> {
  if (!userId) return
  const db = await openVaultDb()
  if (!db) return
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(WARRANTIES_STORE, 'readwrite')
      tx.objectStore(WARRANTIES_STORE).put({ userId, updatedAt: Date.now(), rows } satisfies WarrantyCacheRecord<T>)
      tx.oncomplete = () => resolve()
      tx.onerror = () => resolve()
    } catch { resolve() }
  })
}

export async function loadCachedWarranties<T>(userId: string): Promise<T[]> {
  if (!userId) return []
  const db = await openVaultDb()
  if (!db) return []
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(WARRANTIES_STORE, 'readonly')
      const req = tx.objectStore(WARRANTIES_STORE).get(userId)
      req.onsuccess = () => resolve(Array.isArray(req.result?.rows) ? req.result.rows : [])
      req.onerror = () => resolve([])
    } catch { resolve([]) }
  })
}

export async function enqueueOfflineUpload(entry: Omit<PendingOfflineUpload, 'id' | 'createdAt'>): Promise<PendingOfflineUpload | null> {
  if (!entry.userId || !entry.blob || entry.blob.size === 0) return null
  const db = await openVaultDb()
  if (!db) return null
  const item: PendingOfflineUpload = { ...entry, id: `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`, createdAt: Date.now() }
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(PENDING_UPLOADS_STORE, 'readwrite')
      tx.objectStore(PENDING_UPLOADS_STORE).put(item)
      tx.oncomplete = () => resolve(item)
      tx.onerror = () => resolve(null)
    } catch { resolve(null) }
  })
}

export async function getPendingOfflineUploads(userId: string): Promise<PendingOfflineUpload[]> {
  if (!userId) return []
  const db = await openVaultDb()
  if (!db) return []
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(PENDING_UPLOADS_STORE, 'readonly')
      const req = tx.objectStore(PENDING_UPLOADS_STORE).getAll()
      req.onsuccess = () => {
        const all = (req.result as PendingOfflineUpload[] | undefined) || []
        resolve(all.filter((i) => i.userId === userId).sort((a, b) => a.createdAt - b.createdAt))
      }
      req.onerror = () => resolve([])
    } catch { resolve([]) }
  })
}

export async function removePendingOfflineUpload(id: string): Promise<void> {
  if (!id) return
  const db = await openVaultDb()
  if (!db) return
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(PENDING_UPLOADS_STORE, 'readwrite')
      tx.objectStore(PENDING_UPLOADS_STORE).delete(id)
      tx.oncomplete = () => resolve()
      tx.onerror = () => resolve()
    } catch { resolve() }
  })
}

function mediaCacheKey(filePath: string): string { return `/offline-media/${encodeURIComponent(filePath)}` }

export async function getCachedMediaPaths(): Promise<Set<string>> {
  const db = await openVaultDb()
  if (!db) return new Set()
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(MEDIA_INDEX_STORE, 'readonly')
      const req = tx.objectStore(MEDIA_INDEX_STORE).getAll()
      req.onsuccess = () => resolve(new Set(((req.result as MediaIndexEntry[]) || []).map((e) => e.filePath)))
      req.onerror = () => resolve(new Set())
    } catch { resolve(new Set()) }
  })
}

export async function getCachedReceiptMedia(filePath: string): Promise<Blob | null> {
  if (!filePath || typeof window === 'undefined' || !('caches' in window)) return null
  try {
    const cache = await window.caches.open(MEDIA_CACHE_NAME)
    const response = await cache.match(mediaCacheKey(filePath))
    if (!response) return null
    const blob = await response.blob()
    if (!blob || blob.size === 0) return null
    const db = await openVaultDb()
    if (db) {
      const tx = db.transaction(MEDIA_INDEX_STORE, 'readwrite')
      tx.objectStore(MEDIA_INDEX_STORE).put({ filePath, size: blob.size, lastAccessed: Date.now() } satisfies MediaIndexEntry)
    }
    return blob
  } catch { return null }
}

export async function cacheReceiptMedia(filePath: string, blob: Blob): Promise<void> {
  if (!filePath || !blob || blob.size === 0 || blob.size > MAX_MEDIA_CACHE_BYTES) return
  if (typeof window === 'undefined' || !('caches' in window)) return
  const db = await openVaultDb()
  if (!db) return
  try {
    const existing = await new Promise<MediaIndexEntry[]>((resolve) => {
      const tx = db.transaction(MEDIA_INDEX_STORE, 'readonly')
      const req = tx.objectStore(MEDIA_INDEX_STORE).getAll()
      req.onsuccess = () => resolve((req.result as MediaIndexEntry[]) || [])
      req.onerror = () => resolve([])
    })
    const cache = await window.caches.open(MEDIA_CACHE_NAME)
    const others = existing.filter((e) => e.filePath !== filePath).sort((a, b) => a.lastAccessed - b.lastAccessed)
    let totalBytes = others.reduce((sum, item) => sum + (item.size || 0), 0)
    const evicted: string[] = []
    while (others.length > 0 && totalBytes + blob.size > MAX_MEDIA_CACHE_BYTES) {
      const oldest = others.shift()
      if (!oldest) break
      totalBytes -= oldest.size || 0
      evicted.push(oldest.filePath)
      await cache.delete(mediaCacheKey(oldest.filePath)).catch(() => {})
    }
    await cache.put(mediaCacheKey(filePath), new Response(blob, { headers: { 'Content-Type': blob.type || 'application/octet-stream' } }))
    await new Promise<void>((resolve) => {
      const tx = db.transaction(MEDIA_INDEX_STORE, 'readwrite')
      const store = tx.objectStore(MEDIA_INDEX_STORE)
      for (const oldPath of evicted) store.delete(oldPath)
      store.put({ filePath, size: blob.size, lastAccessed: Date.now() } satisfies MediaIndexEntry)
      tx.oncomplete = () => resolve()
      tx.onerror = () => resolve()
    })
  } catch {}
}

export async function clearOfflineVault(): Promise<void> {
  if (typeof window === 'undefined') return
  try {
    if ('caches' in window) await window.caches.delete(MEDIA_CACHE_NAME)
    const db = await openVaultDb()
    if (db) {
      await new Promise<void>((resolve) => {
        const tx = db.transaction([WARRANTIES_STORE, MEDIA_INDEX_STORE, PENDING_UPLOADS_STORE], 'readwrite')
        tx.objectStore(WARRANTIES_STORE).clear()
        tx.objectStore(MEDIA_INDEX_STORE).clear()
        tx.objectStore(PENDING_UPLOADS_STORE).clear()
        tx.oncomplete = () => resolve()
        tx.onerror = () => resolve()
        tx.onabort = () => resolve()
      })
    }
  } catch {}
}