'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'

const BACKUP_KEY = 'rv_auth_backup'

export function AuthRedirect() {
  const router = useRouter()

  useEffect(() => {
    let cancelled = false

    import('@/lib/supabase/client').then(async ({ createClient }) => {
      const supabase = createClient()
      const {
        data: { session },
      } = await supabase.auth.getSession()

      if (session) {
        if (!cancelled) router.replace('/dashboard')
        return
      }

      try {
        const raw = window.localStorage.getItem(BACKUP_KEY)
        if (raw) {
          const parsed = JSON.parse(raw) as { access_token?: string; refresh_token?: string }
          if (parsed.access_token && parsed.refresh_token) {
            const { data, error } = await supabase.auth.setSession({
              access_token: parsed.access_token,
              refresh_token: parsed.refresh_token,
            })
            if (!error && data.session && !cancelled) {
              router.replace('/dashboard')
              return
            }
          }
        }
      } catch {
        window.localStorage.removeItem(BACKUP_KEY)
      }
    })

    return () => {
      cancelled = true
    }
  }, [router])

  return null
}