'use client'

export const instant = false

import { useEffect } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import {
  ShieldCheck,
  Sparkles,
  BellRing,
  FileSpreadsheet,
  ArrowRight,
  CheckCircle2,
  Receipt,
} from 'lucide-react'

export default function LandingPage() {
  const router = useRouter()
  const supabase = createClient()

  useEffect(() => {
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (user) {
        router.replace('/dashboard')
      }
    })
  }, [router, supabase])

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Top Navbar */}
      <header className="bg-white/80 backdrop-blur border-b sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2 font-bold text-lg">
            <ShieldCheck className="w-6 h-6 text-emerald-600" />
            <span>Receipt & Warranty Vault</span>
          </div>
          <div className="flex items-center gap-4">
            <Link
              href="/login"
              className="text-sm font-medium text-slate-600 hover:text-slate-900"
            >
              Log In
            </Link>
            <Link
              href="/login"
              className="bg-slate-900 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-slate-800 transition"
            >
              Get Started Free
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <main className="flex-1">
        <section className="max-w-4xl mx-auto px-6 pt-20 pb-16 text-center space-y-6">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-semibold">
            <Sparkles className="w-3.5 h-3.5" />
            <span>AI-Powered Receipt & Warranty Protection</span>
          </div>

          <h1 className="text-4xl sm:text-6xl font-extrabold tracking-tight text-slate-900 leading-tight">
            Never lose a warranty claim or tax write-off again.
          </h1>

          <p className="text-lg sm:text-xl text-slate-600 max-w-2xl mx-auto">
            Snap a photo or upload a PDF invoice. Our AI extracts items, dates, and warranty
            periods automaticallyâ€”and emails you 30 days before coverage expires.
          </p>

          <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
            <Link
              href="/login"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-emerald-600 text-white px-7 py-3.5 rounded-xl font-semibold text-base hover:bg-emerald-700 shadow-sm transition"
            >
              <span>Create Your Free Vault</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              href="/login"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-white border text-slate-700 px-7 py-3.5 rounded-xl font-semibold text-base hover:bg-slate-100 transition"
            >
              <span>Sign In</span>
            </Link>
          </div>

          <div className="pt-4 flex flex-wrap items-center justify-center gap-6 text-xs text-slate-500">
            <span className="flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              Supports Photos & PDFs
            </span>
            <span className="flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              Auto BS-to-AD Date Conversion
            </span>
            <span className="flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              Encrypted Cloud Storage
            </span>
          </div>
        </section>

        {/* Feature Grid */}
        <section className="max-w-6xl mx-auto px-6 py-16 border-t">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="bg-white border rounded-2xl p-6 shadow-sm space-y-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                <Receipt className="w-5 h-5" />
              </div>
              <h3 className="text-lg font-bold">Instant AI Extraction</h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Upload faded thermal receipts, warranty cards, or PDF invoices. AI automatically
                detects merchants, amounts, warranty durations, and converts Bikram Sambat (BS)
                dates to AD.
              </p>
            </div>

            <div className="bg-white border rounded-2xl p-6 shadow-sm space-y-3">
              <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
                <BellRing className="w-5 h-5" />
              </div>
              <h3 className="text-lg font-bold">30-Day Expiration Alerts</h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Receive an automatic email alert 30 days before any appliance or electronic
                warranty runs out, giving you time to inspect and claim repairs while still covered.
              </p>
            </div>

            <div className="bg-white border rounded-2xl p-6 shadow-sm space-y-3">
              <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
                <FileSpreadsheet className="w-5 h-5" />
              </div>
              <h3 className="text-lg font-bold">1-Click Tax CSV Export</h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Flag business purchases and college or medical receipts as tax-deductible, store
                the original proof safely in the cloud, and export a clean CSV spreadsheet anytime.
              </p>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="bg-white border-t py-8 px-6 text-center text-xs text-slate-500">
        &copy; 2026 Receipt & Warranty Vault. Built for effortless warranty &
        expense protection.
      </footer>
    </div>
  )
}
