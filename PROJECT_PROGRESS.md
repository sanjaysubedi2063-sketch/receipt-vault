# ReceiptVault — Project Progress, Architecture & Master Roadmap

**Last Updated:** December 13, 2026  
**Live Web App:** https://vault.sanjaysubedi.com.np  
**Repository:** https://github.com/sanjaysubedi2063-sketch/receipt-vault.git (`main`)

---

## Product Vision
**ReceiptVault** is a web, PWA, and Android mobile app evolving from a receipt & warranty vault into a **proof-backed Personal + Business Expense Record-Keeping System** built for Nepali individuals, freelancers, and small businesses.
- **Core Differentiator:** AI-powered bill scanning (Nepali BS-to-AD dates, 9-digit PAN/VAT numbers, 13% VAT splits) paired with 5-second bill-less quick expense entry, Personal/Business separation, Nepali Fiscal Year (Shrawan–Ashadh) reporting, and audit-ready exports.
- **Deliberate Non-Goals (v1–v2):** Inventory management, customer sales invoicing (Bikri Khata), double-entry accounting, payroll, or bank SMS scraping.

---

## Tech Stack
- **Framework:** Next.js 16.5.0 (App Router, Turbopack), React, TypeScript
- **Styling & Theming:** Tailwind CSS v4 (class-based `dark` variant via `@custom-variant`)
- **Backend & Auth:** Supabase (`@supabase/supabase-js`), Postgres (`receipts`, `warranty_items`), Supabase Storage
- **AI Parsing:** Google GenAI SDK (`@google/genai`, `gemini-2.5-flash`) with structured JSON output
- **Email Alerts:** Resend (`resend`)
- **Mobile Wrapper:** Capacitor (`@capacitor/android`, `app`, `camera`, `filesystem`, `preferences`, `share`, `status-bar`)
- **Offline & Local Privacy:** IndexedDB (`lib/offline-db.ts`), `localStorage`, client-side `BiometricAppLock.tsx`

---

## Completed Milestones
- [x] **Core Vault & AI Receipt Parsing:** Upload JPG, PNG, WEBP, HEIC, or PDF (up to 10 MB) to extract merchant, 9-digit Nepali PAN/VAT, invoice number, BS-to-AD date conversion, taxable/VAT split, return window, and warranty months.
- [x] **Nepali Tax & Business Features:** Dynamic VAT calculation (`defaultVatRate`, default 13%), duplicate bill checks, BS + AD date format options, and PAN/VAT CSV/ZIP exports.
- [x] **Automated Reminders (`/api/cron/reminders`):** Daily grouped email digests via Resend at 30, 7, and 1 day before warranty expiry, plus 2 days before store return windows close.
- [x] **Light / Dark / System Theme Support (commit `f466cc4`):**
  - 3-way theme switcher in Settings synced with Supabase `user_metadata`.
  - Pre-paint initialization script (`rv_theme` / `rv_user_settings_v1`) to prevent white launch flashes on web and Android.
  - Neutral light preview frames (`bg-slate-100 dark:bg-slate-200`) for receipt images and PDFs.
- [x] **Mobile Ergonomics & Dashboard Cleanup:** Moved APK downloads strictly to Settings and added mobile bottom navigation clearance (`pb-24 md:pb-12`).
- [x] **API Security Baseline:** Verified `supabase.auth.getUser()`, MIME/size limits, and in-memory rate limiting (15 scans / 10 min) on `/api/parse-receipt`, plus `CRON_SECRET` bearer check on `/api/cron/reminders`.
- [x] **VS Code Workspace Setup:** Configured `.vscode/settings.json` to silence Tailwind v4 `@custom-variant` lint warnings and exclude `android/` from VS Code Java/Gradle auto-import.

---

## Active Roadmap: Security + Expense Record-Keeping System

### Phase 0: Security Hardening (Immediate Priority)
- [ ] Update `/api/cron/reminders` to fail closed if `CRON_SECRET` is unset (`if (!process.env.CRON_SECRET || authHeader !== ...)`).
- [ ] Audit `lib/offline-db.ts` and `components/BiometricAppLock.tsx` for device-level storage cleanup on sign-out and lock-bypass edge cases.
- [ ] Verify Supabase Row-Level Security (RLS) and Storage bucket policies strictly enforce `auth.uid() = user_id`.

### Phase 1: Expense Schema, Dual Entry & AI Auto-Classification
- [ ] Run Supabase SQL migration on `receipts`: make receipt file/image URL nullable; add `scope` (`personal` | `business`), `category`, `payment_method`, `bill_type`, `notes`, `is_reimbursable`, `reimbursed_at`, and `is_vat_claimable`; add composite user/date/scope indexes.
- [ ] Create shared expense config (`lib/expense-config.ts`) and TypeScript types (`lib/types/expense.ts`).
- [ ] Upgrade `/api/parse-receipt` Gemini schema & prompt to auto-detect `suggested_category`, `detected_payment_method`, and `bill_type`.
- [ ] Build dual-mode **Add Entry** flow: **Scan Bill (AI)** + **5-Second Quick Expense** (`components/QuickExpenseForm.tsx`) for bill-less cash/wallet spends.
- [ ] Support **"Attach Proof Later"** on `no_bill` entries from the receipt detail view.

### Phase 2: Unified Expense Dashboard & Nepali Fiscal-Year Analytics
- [ ] Add `lib/nepali-fiscal.ts` with exact BS fiscal-year date boundaries (Shrawan 1 to Ashadh end) and monthly VAT filing countdown (25th of following Nepali month).
- [ ] Add `All | Personal | Business` scope switcher and period selector (This Month, Last Month, This Fiscal Year, Last Fiscal Year, Custom Range) to `/dashboard`.
- [ ] Build scope-aware KPI summary strip (Total Spend, Top Category, Payment Split, Proof Coverage; plus Business-specific **Claimable Input VAT**, Proof Audit Score, and Reimbursable Pending).
- [ ] Add lightweight Category Spend breakdown bars, 6-month trend chart, and inline ledger filters.

### Phase 3: Accountant-Grade Exports & Business Utilities
- [ ] Upgrade Export Modal (`components/ExpenseExportModal.tsx`) with Scope, Period, and Bill Type filters.
- [ ] Support 3 export outputs: Standard Expense CSV, Nepal Purchase Register (*Kharid Khata*) CSV, and Audit-Ready ZIP bundle with cleanly named receipt proofs.
- [ ] Add soft duplicate warnings for manual quick expenses (`merchant + amount + purchase_date`) alongside existing PAN/invoice duplicate checks.
- [ ] Add one-tap **Mark Reimbursed** workflow for reimbursable expenses.

### Phase 4: Offline Expense Sync, Soft Budgets & UI/Dark-Mode Polish
- [ ] Upgrade `lib/offline-db.ts` schema for new expense fields + offline pending expense queue that syncs to Supabase when back online.
- [ ] Add optional `expense_budgets` table (with RLS) and Settings controls for default scope, default payment method, and soft monthly spending limits.
- [ ] Audit `/login`, dashboard modals, and all new expense components for Dark Mode contrast and wire `userSettings.dateFormat` consistently across all cards and modals.
- [ ] Full end-to-end QA on web (`vault.sanjaysubedi.com.np`) and Android APK.

---

## Build & Deployment Workflow
1. **Web / PWA:** Run `npm run build` locally, then `git push` to `main` for automatic deployment.
2. **Android APK:** Run `npx cap sync android`, then build the APK via Android Studio / Gradle.
