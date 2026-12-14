# ReceiptVault — Expense Record-Keeping Master Roadmap

## Product Guardrails
- **Core Identity:** Proof-backed Personal + Business expense record-keeping & warranty ledger tailored for Nepal.
- **Included:** Personal & Business spaces (`vault_space`), 13% VAT & 9-digit PAN/VAT tracking, Nepali payment methods (Cash, eSewa, Khalti, Fonepay, Bank Transfer, Card), bill classification (`vat_invoice`, `pan_bill`, `general_receipt`, `no_bill`), Shrawan 1–Ashadh end Nepali fiscal year reporting, and accountant-grade ZIP + CSV exports.
- **Out of Scope:** Inventory/stock tracking, customer invoicing, double-entry general ledger accounting, bank SMS scraping.

## Completed Phases
- [x] **Phase 0 — Security Hardening:**
  - Patched `/api/cron/reminders` to fail closed if `CRON_SECRET` is missing.
  - Hardened `lib/offline-db.ts` (`clearOfflineVault` awaits IndexedDB transaction completion) and Settings logout (`app/dashboard/settings/page.tsx`) to purge offline vault + auth backup on sign-out.
  - Hardened `components/BiometricAppLock.tsx` to cover the screen immediately on background when `0ms` lock is configured and fail closed on transient errors when enabled.
  - Audited Supabase RLS policies on `receipts`, `warranty_items`, and `storage.objects`.
- [x] **Phase 1 — Data Model & 5-Second Quick Expense:**
  - Extended `public.receipts` with `payment_method`, `bill_type`, `notes`, `is_reimbursable`, `reimbursed_at`, `is_vat_claimable` + composite indexes and backfilled existing rows.
  - Created `lib/expense-config.ts` with standardized categories, Nepali payment methods, bill-type derivation, and 9-digit PAN/VAT claimable rules.
  - Upgraded `/api/parse-receipt` Gemini AI extraction to auto-classify `category`, `payment_method`, and `bill_type`.
  - Built `components/QuickExpenseModal.tsx` and wired it into `app/dashboard/page.tsx` along with bill-less delete cleanup.

## Next Phases
- [ ] **Phase 2 — Unified Expense Ledger, Badges & Filters:** Surface payment method, bill type, VAT-claimable, and reimbursable badges on cards; add filter chips (`Unbilled`, `VAT Invoices`, `Reimbursable`, `Payment Method`, `Category`) and quick status toggles.
- [x] **Phase 3 — Nepal Financial Overview & Shrawan-Ashadh Fiscal Year Analytics:** Created `lib/nepal-fiscal.ts` with dynamic `This Month`, `Last 30 Days`, and Nepali Shrawan-Ashadh fiscal years (`FY 2083/84`, `FY 2082/83`, `FY 2081/82`); upgraded KPI overview to 4 financial cards (Total Spend & Personal/Business split, Claimable 13% VAT, Pending Reimbursements & Proof Coverage %, Protected Value); added clickable Category and Payment Method breakdowns with dark-mode support.
- [x] **Phase 4 — Accountant-Grade CA / Tax Export Pack & Dark Mode Polish:** Built `lib/ca-export.ts` with UTF-8 BOM + formula-safe CSV escaping, fixed Business Name/PAN metadata rows, enriched ledger export (`Payment Method`, `Bill Type`, `VAT Claimable`, `Reimbursable`, `ZIP Proof Path`, `Notes`), deduplicated VAT Purchase Register CSV with totals row, CA Summary TXT, and structured ZIP proof folders (`VAT_Invoices/`, `PAN_Bills/`, `General_Receipts/`); added filtered-view CSV export and dark-mode polish across dashboard surfaces.
- [x] **Phase 5 — Bikram Sambat (BS) Dates, Nepali Month Filter & Edge Runtime Cleanup:** Built zero-dependency `lib/bikram-sambat.ts` (BS 2080-2084), displayed BS dates alongside AD dates on ledger cards and search, added Shrawan-Ashadh Nepali month filtering across KPIs/charts/exports, added `Purchase Date (BS)` column to CA Ledger & VAT Register CSVs, and removed deprecated Edge Runtime from `app/pwa-screenshot/route.tsx`.
- [x] **Phase 6 — Business CA Audit-Readiness Strip, 25th BS Filing Countdown & FY 2083/84 VAT Guard:** Added IRD 25th-of-BS-month VAT/TDS filing countdown in `lib/bikram-sambat.ts`, Finance Act 2083 VAT rate detection (13% claimable vs 5% non-claimable) in `lib/ca-export.ts`, and a Business CA Readiness Strip in `app/dashboard/page.tsx` flagging missing 9-digit PANs, Anusuchi 13 (>NPR 1L) vendors without PAN, missing invoice numbers/proofs, and duplicate bills with 1-click filtering.
- [x] **Phase 7 — 1-Click Attach Bill Proof & Dark-Mode Modal Polish:** Added direct 1-click `Attach Proof` upload (auto-compressed image or PDF) on unbilled ledger cards that uploads to Supabase Storage, recalculates `bill_type`, and clears missing-proof CA audit warnings; completed dark-mode styling for ledger action buttons and the Edit Expense modal.
- [x] **Phase 8 — Native Android CA Export & Share Sheet Bridge:** Added `ReceiptVaultExportPlugin.java` and registered it in `MainActivity.java` so CA ZIP and CSV exports inside the Android WebView save to `Downloads/ReceiptVault/` and open the native Android share sheet; bumped Android app version to `1.1` (`versionCode 2`).
- [x] **Phase 8B — Native Android Share Target (`ACTION_SEND` / `ACTION_SEND_MULTIPLE`):** Added `SEND` and `SEND_MULTIPLE` intent filters for images and PDFs in `AndroidManifest.xml`, `ReceiptVaultSharePlugin.java`, `MainActivity.onNewIntent`, and dashboard ingestion so sharing receipts from WhatsApp, Viber, or eSewa opens ReceiptVault directly into the AI scan queue.
- [x] **Phase 9 — Dashboard Component Extraction:** Extracted `FinancialOverviewPanel.tsx` and `EditExpenseModal.tsx` out of `app/dashboard/page.tsx`.
- [x] **Phase 10A -- Recurring Bills & Price-Drift Radar:** Added `lib/recurring-radar.ts` and `components/RecurringBillsCard.tsx` with AD/BS due dates and price-creep alerts.
- [x] **Phase 10B -- Warranty Claim Pack & Redacted Resale Proof Card:** Added `lib/proof-pack.ts` and `components/ProofPackModal.tsx` with live PNG generator, adjustable bill privacy redaction bars, service-center dialer, WhatsApp text copy, Print/PDF, and Android Share Sheet export.
- [x] **Phase 10C -- Split Bill & Udharo Tracker:** Added `lib/split-ledger.ts`, `components/UdharoTrackerCard.tsx`, and `components/SplitBillModal.tsx` with equal/custom splits, 1-tap WhatsApp settlement nudges, 1-tap Mark Settled, and automatic net Personal Spend adjustment.
- [x] **Phase 11 -- 0-Tap Notification Auto-Capture (v1.3):** Added on-device Android `ReceiptVaultNotificationService` + `ReceiptVaultNotifyPlugin`, local Nepal debit alert parser (`lib/nepal-alert-parser.ts`), and 1-tap `AutoCaptureInboxCard` with SMS paste fallback.
