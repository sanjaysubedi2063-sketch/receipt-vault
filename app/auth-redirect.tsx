'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'

const BACKUP_KEY = 'rv_auth_backup'

function revealLandingPage() {
  if (typeof document !== 'undefined') {
    document.documentElement.classList.remove('rv-restoring')
  }
}

export function AuthRedirect() {
  const router = useRouter()

  useEffect(() => {
    let cancelled = false

    async function restoreSession() {
      const supabase = createClient()
      const {
        data: { session },
      } = await supabase.auth.getSession()

      if (session) {
        if (!cancelled) router.replace('/dashboard')
        return
      }

      const raw = window.localStorage.getItem(BACKUP_KEY)

      // When offline, trust the local backup and let /dashboard load from cache
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        if (raw) {
          if (!cancelled) router.replace('/dashboard')
          return
        }
        if (!cancelled) revealLandingPage()
        return
      }

      try {
        if (raw) {
          const parsed = JSON.parse(raw) as { access_token?: string; refresh_token?: string }
          if (parsed.access_token && parsed.refresh_token) {
            const { data, error } = await supabase.auth.setSession({
              access_token: parsed.access_token,
              refresh_token: parsed.refresh_token,
            })
            if (!error && data.session) {
              if (!cancelled) router.replace('/dashboard')
              return
            }
          }
          window.localStorage.removeItem(BACKUP_KEY)
        }
      } catch {
        window.localStorage.removeItem(BACKUP_KEY)
      }

      if (!cancelled) {
        revealLandingPage()
      }
    }

    restoreSession()

    return () => {
      cancelled = true
    }
  }, [router])

  return null
}