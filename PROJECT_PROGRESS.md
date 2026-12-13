# ReceiptVault — Project Progress & Architecture

**Last Updated:** December 13, 2026  
**Live Web App:** https://vault.sanjaysubedi.com.np  
**Repository:** https://github.com/sanjaysubedi2063-sketch/receipt-vault.git (`main`)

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
- [x] **Nepali Tax & Business Features:** Dynamic VAT calculation (`defaultVatRate`), duplicate bill checks, BS + AD date format options, and PAN/VAT CSV/ZIP exports.
- [x] **Automated Reminders (`/api/cron/reminders`):** Daily grouped email digests via Resend at 30, 7, and 1 day before warranty expiry, plus 2 days before store return windows close.
- [x] **Light / Dark / System Theme Support (commit `f466cc4`):**
  - 3-way theme switcher in Settings synced with Supabase `user_metadata`.
  - Pre-paint initialization script (`rv_theme` / `rv_user_settings_v1`) to prevent white launch flashes on web and Android.
  - Neutral light preview frames (`bg-slate-100 dark:bg-slate-200`) for receipt images and PDFs.
- [x] **Mobile Ergonomics & Dashboard Cleanup:** Moved APK downloads strictly to Settings and added mobile bottom navigation clearance (`pb-24 md:pb-12`).
- [x] **API Security Baseline:** Verified `supabase.auth.getUser()`, MIME/size limits, and in-memory rate limiting (15 scans / 10 min) on `/api/parse-receipt`, plus `CRON_SECRET` bearer check on `/api/cron/reminders`.
- [x] **VS Code Workspace Setup:** Configured `.vscode/settings.json` to silence Tailwind v4 `@custom-variant` lint warnings and exclude `android/` from VS Code Java/Gradle auto-import.

---

## Next Steps / Backlog
- [ ] **Security Hardening:**
  - Update `/api/cron/reminders` to fail closed if `CRON_SECRET` is unset (`if (!process.env.CRON_SECRET || authHeader !== ...)`).
  - Audit `lib/offline-db.ts` and `components/BiometricAppLock.tsx` for device-level storage and lock-bypass edge cases.
  - Verify Supabase Row-Level Security (RLS) and Storage bucket policies strictly enforce `auth.uid() = user_id`.
- [ ] **UI & Dark Mode Polish:**
  - Audit `/login` and dashboard modals for any remaining bright white or low-contrast surfaces in Dark mode.
  - Wire `userSettings.dateFormat` (BS + AD vs AD only) consistently across all warranty item cards and modals.
- [ ] **End-to-End QA:**
  - Full verification pass on web (`vault.sanjaysubedi.com.np`) and Android APK (theme switching, offline cache, VAT calculation, biometric lock, and mobile bottom navigation).

---

## Build & Deployment Workflow
1. **Web / PWA:** Run `npm run build` locally, then `git push` to `main` for automatic deployment.
2. **Android APK:** Run `npx cap sync android`, then build the APK via Android Studio / Gradle.
