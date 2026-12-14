import PasskeyShim from '../components/PasskeyShim';
import type { Metadata, Viewport } from 'next'
import { Inter } from 'next/font/google'
import { Suspense } from 'react'
import { BiometricGate } from '@/components/BiometricAppLock'
import './globals.css'

const inter = Inter({ subsets: ['latin'] })

export const viewport: Viewport = {
  themeColor: '#059669',
  width: 'device-width',
  initialScale: 1,
}

export const metadata: Metadata = {
  metadataBase: new URL('https://vault.sanjaysubedi.com.np'),
  title: 'Receipt & Warranty Vault | AI Receipt Scanner & Warranty Tracker',
  description:
    'Scan receipts with AI, track warranty expiration dates automatically, get multi-stage email alerts, and export tax-deductible expenses.',
  applicationName: 'Receipt & Warranty Vault',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'ReceiptVault',
  },
  openGraph: {
    title: 'Receipt & Warranty Vault',
    description:
      'Never lose a receipt or miss a warranty deadline. Snap receipts with AI and export tax-ready bundles.',
    url: 'https://vault.sanjaysubedi.com.np',
    siteName: 'Receipt & Warranty Vault',
    type: 'website',
  },
}

const PRE_PAINT_SCRIPT = `(function(){try{var mode='system';try{var raw=localStorage.getItem('rv_theme');if(raw==='light'||raw==='dark'||raw==='system'){mode=raw;}else{var sRaw=localStorage.getItem('rv_user_settings_v1');if(sRaw){var s=JSON.parse(sRaw);if(s&&(s.themeMode==='light'||s.themeMode==='dark'||s.themeMode==='system')){mode=s.themeMode;}}}}catch(e){}var prefersDark=window.matchMedia&&window.matchMedia('(prefers-color-scheme: dark)').matches;var isDark=mode==='dark'||(mode==='system'&&prefersDark);document.documentElement.classList.toggle('dark',isDark);document.documentElement.style.colorScheme=isDark?'dark':'light';if(window.Capacitor&&window.Capacitor.isNativePlatform&&window.Capacitor.isNativePlatform()&&localStorage.getItem('rv_auth_backup')&&localStorage.getItem('rv_biometric_lock')!=='0'){document.documentElement.classList.add('rv-locked');}}catch(e){}})();`

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <style
          dangerouslySetInnerHTML={{
            __html: `html.rv-locked [data-rv-app-content]{visibility:hidden!important}html.rv-locked [data-rv-lock-screen]{display:flex!important;opacity:1!important;pointer-events:auto!important}`,
          }}
        />
        <script
          dangerouslySetInnerHTML={{
            __html: PRE_PAINT_SCRIPT,
          }}
        />
      </head>
      <body className={`${inter.className} antialiased bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100 transition-colors duration-150`}>
        <PasskeyShim />
        <BiometricGate>
          <Suspense fallback={null}>{children}</Suspense>
        </BiometricGate>
        <script
          dangerouslySetInnerHTML={{
            __html: `if ('serviceWorker' in navigator) { var isNative = Boolean(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform()); if (isNative) { navigator.serviceWorker.getRegistrations().then(function(regs) { regs.forEach(function(r) { r.unregister(); }); }).catch(function(){}); } else { window.addEventListener('load', function() { navigator.serviceWorker.register('/sw.js').catch(function() {}); }); } }`,
          }}
        />
      </body>
    </html>
  )
}
