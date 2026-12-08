import { createBrowserClient } from '@supabase/ssr'

const BACKUP_KEY = 'rv_auth_backup'

export function createClient() {
  const client = createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookieOptions: {
        maxAge: 60 * 60 * 24 * 365,
        path: '/',
        sameSite: 'lax',
      },
    }
  )

  if (typeof window !== 'undefined' && !(window as unknown as { __rvAuthHooked?: boolean }).__rvAuthHooked) {
    ;(window as unknown as { __rvAuthHooked?: boolean }).__rvAuthHooked = true
    client.auth.onAuthStateChange((event, session) => {
      try {
        if (session?.access_token && session?.refresh_token) {
          window.localStorage.setItem(
            BACKUP_KEY,
            JSON.stringify({
              access_token: session.access_token,
              refresh_token: session.refresh_token,
            })
          )
        } else if (event === 'SIGNED_OUT') {
          window.localStorage.removeItem(BACKUP_KEY)
        }
      } catch {
        // Ignore storage errors
      }
    })
  }

  return client
}