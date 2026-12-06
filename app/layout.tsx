import type { Metadata } from 'next'
import { Inter } from 'next/font/google'
import { Suspense } from 'react'
import './globals.css'

const inter = Inter({ subsets: ['latin'] })

export const metadata: Metadata = {
  title: 'Receipt & Warranty Vault | AI Receipt Scanner & Warranty Tracker',
  description:
    'Scan receipts with AI, track warranty expiration dates automatically, get 30-day email alerts, and export tax-deductible expenses.',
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
      </body>
    </html>
  )
}