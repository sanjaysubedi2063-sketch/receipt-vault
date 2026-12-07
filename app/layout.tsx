import type { Metadata, Viewport } from 'next'
import { Inter } from 'next/font/google'
import { Suspense } from 'react'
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

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en">
      <body className={`${inter.className} antialiased bg-slate-50 text-slate-900`}>
        <Suspense fallback={null}>{children}</Suspense>
        <script
          dangerouslySetInnerHTML={{
            __html: `if ('serviceWorker' in navigator) { window.addEventListener('load', function() { navigator.serviceWorker.register('/sw.js').catch(function() {}); }); }`,
          }}
        />
      </body>
    </html>
  )
}
