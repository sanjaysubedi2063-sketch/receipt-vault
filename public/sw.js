const CACHE_NAME = 'receipt-vault-pwa-v6'
const SHARE_CACHE = 'receipt-vault-share-cache'
const APP_SHELL = ['/', '/dashboard', '/login', '/icon', '/apple-icon']

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)).catch(() => {})
  )
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME && key !== SHARE_CACHE)
          .map((key) => caches.delete(key))
      )
    )
  )
  self.clients.claim()
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  const url = new URL(request.url)

  // Handle files shared via Android OS Share Tray
  if (request.method === 'POST' && url.pathname === '/share-target') {
    event.respondWith(
      (async () => {
        try {
          const formData = await request.formData()
          const file = formData.get('receipt')
          if (file && file instanceof File && file.size > 0) {
            const cache = await caches.open(SHARE_CACHE)
            const headers = new Headers({
              'Content-Type': file.type || 'application/octet-stream',
              'X-Shared-Filename': encodeURIComponent(file.name || 'shared-receipt.jpg'),
            })
            await cache.put('/shared-file', new Response(file, { headers }))
          }
        } catch (err) {}
        return Response.redirect('/dashboard?shared=1', 303)
      })()
    )
    return
  }

  if (request.method !== 'GET') return
  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/')) {
    return
  }

  // Cache-first for immutable Next.js static JS/CSS bundles
  if (url.pathname.startsWith('/_next/static/')) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached
        return fetch(request).then((response) => {
          if (response && response.status === 200) {
            const clone = response.clone()
            caches.open(CACHE_NAME).then((cache) => cache.put(request, clone))
          }
          return response
        })
      })
    )
    return
  }

  // Network-first with offline cache fallback for pages & assets
  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response && response.status === 200 && response.type === 'basic') {
          const clone = response.clone()
          caches.open(CACHE_NAME).then((cache) => cache.put(request, clone))
        }
        return response
      })
      .catch(async () => {
        const cached = await caches.match(request, { ignoreSearch: request.mode === 'navigate' })
        if (cached) return cached
        if (request.mode === 'navigate') {
          const dash = await caches.match('/dashboard')
          if (dash) return dash
        }
        return new Response('Offline', { status: 503 })
      })
  )
})