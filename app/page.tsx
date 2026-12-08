import { Suspense } from 'react'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { DownloadAppButton } from '@/components/DownloadAppButton'
import { AuthRedirect } from './auth-redirect'
import {
  ShieldCheck,
  Sparkles,
  BellRing,
  FileSpreadsheet,
  ArrowRight,
  CheckCircle2,
  Receipt,
  Briefcase,
  Smartphone,
  FileCheck2,
} from 'lucide-react'

export default async function LandingPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (user) {
    redirect('/dashboard')
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      <style>{`
        html.rv-restoring { background-color: #f8fafc; }
        html.rv-restoring body { opacity: 0 !important; pointer-events: none !important; }
        html.rv-restoring::after {
          content: "";
          position: fixed;
          top: 50%;
          left: 50%;
          width: 34px;
          height: 34px;
          margin: -17px 0 0 -17px;
          border: 3px solid #e2e8f0;
          border-top-color: #059669;
          border-radius: 50%;
          animation: rv-spin 0.7s linear infinite;
          z-index: 9999;
        }
        @keyframes rv-spin { to { transform: rotate(360deg); } }
      `}</style>
      <script
        dangerouslySetInnerHTML={{
          __html: `try{if(localStorage.getItem('rv_auth_backup')){document.documentElement.classList.add('rv-restoring')}}catch(e){}`,
        }}
      />
      <Suspense fallback={null}>
        <AuthRedirect />
      </Suspense>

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
            <span>AI-Powered Receipt, Warranty & PAN/VAT Vault</span>
          </div>

          <h1 className="text-4xl sm:text-6xl font-extrabold tracking-tight text-slate-900 leading-tight">
            Never lose a warranty claim or tax write-off again.
          </h1>

          <p className="text-lg sm:text-xl text-slate-600 max-w-2xl mx-auto">
            Batch-upload photos or PDF bills. Our AI extracts items, serial numbers, PAN/VAT
            splits, return deadlines, and warranty coverage—and alerts you at 30, 7, and 1 day
            before expiration.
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
            <DownloadAppButton variant="secondary" />
          </div>

          <div className="pt-4 flex flex-wrap items-center justify-center gap-6 text-xs text-slate-500">
            <span className="flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              Batch Scan Photos & PDFs
            </span>
            <span className="flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              BS-to-AD & 13% VAT Extraction
            </span>
            <span className="flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              Installable Offline PWA
            </span>
          </div>
        </section>

        {/* Feature Grid */}
        <section className="max-w-6xl mx-auto px-6 py-16 border-t">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            <div className="bg-white border rounded-2xl p-6 shadow-sm space-y-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                <Receipt className="w-5 h-5" />
              </div>
              <h3 className="text-lg font-bold">Batch AI Extraction</h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Upload up to 10 thermal receipts, warranty cards, or PDF invoices at once. Auto-compresses
                images, converts Bikram Sambat (BS) dates to AD, and extracts seller PAN/VAT numbers.
              </p>
            </div>

            <div className="bg-white border rounded-2xl p-6 shadow-sm space-y-3">
              <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
                <BellRing className="w-5 h-5" />
              </div>
              <h3 className="text-lg font-bold">30d / 7d / 1d Alerts & Returns</h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Track store return windows alongside multi-year warranties. Receive automated
                30-day, 7-day, and final-day email reminders or download .ics calendar events.
              </p>
            </div>

            <div className="bg-white border rounded-2xl p-6 shadow-sm space-y-3">
              <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
                <FileSpreadsheet className="w-5 h-5" />
              </div>
              <h3 className="text-lg font-bold">PAN/VAT Bundles & PDF Reports</h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Filter by Nepali Fiscal Year (2082/83, 2083/84) or AD calendar year, then export a
                PAN/VAT CSV, a full ZIP archive with original receipt files, or a print-ready PDF audit sheet.
              </p>
            </div>

            <div className="bg-white border rounded-2xl p-6 shadow-sm space-y-3">
              <div className="w-10 h-10 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center">
                <Briefcase className="w-5 h-5" />
              </div>
              <h3 className="text-lg font-bold">Personal & Business Spaces</h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Separate household warranties from company expenses with one click, and explore
                interactive category, merchant, and monthly spending insights.
              </p>
            </div>

            <div className="bg-white border rounded-2xl p-6 shadow-sm space-y-3">
              <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
                <FileCheck2 className="w-5 h-5" />
              </div>
              <h3 className="text-lg font-bold">1-Click Warranty Claim Packets</h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Need a repair? Download a ready-to-send ZIP packet pairing your serial number,
                service notes, and warranty summary with the original proof of purchase.
              </p>
            </div>

            <div className="bg-white border rounded-2xl p-6 shadow-sm space-y-3">
              <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center">
                <Smartphone className="w-5 h-5" />
              </div>
              <h3 className="text-lg font-bold">Installable Offline PWA</h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Install ReceiptVault directly to your phone or desktop home screen to check serial
                numbers and warranty expiration dates even when you are offline at a service center.
              </p>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="bg-white border-t py-8 px-6 text-center text-xs text-slate-500">
        &copy; 2026 Receipt & Warranty Vault. Built for effortless warranty & expense protection.
      </footer>
    </div>
  )
}
