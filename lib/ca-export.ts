import {
  computeBillType,
  computeIsVatClaimable,
  getBillTypeMeta,
  getCategoryMeta,
  getPaymentMethodMeta,
  normalizeCategory,
  normalizePaymentMethod,
  type BillType,
  type PaymentMethod,
} from '@/lib/expense-config'
import { formatBsIso } from '@/lib/bikram-sambat'

export interface ExportableWarrantyRow {
  id: string
  receipt_id: string
  item_name: string
  serial_number: string | null
  warranty_months: number
  notes?: string | null
  receipts: {
    merchant_name: string
    seller_pan_vat?: string | null
    invoice_number?: string | null
    purchase_date: string
    taxable_amount?: number | null
    vat_amount?: number | null
    total_amount: number
    currency: string
    category?: string | null
    payment_method?: PaymentMethod | null
    bill_type?: BillType | null
    notes?: string | null
    is_reimbursable?: boolean | null
    reimbursed_at?: string | null
    is_vat_claimable?: boolean | null
    vault_space?: 'personal' | 'business' | null
    is_tax_deductible: boolean
    file_path: string
  } | null
}

export interface CaExportMetadata {
  businessName?: string
  businessPanVat?: string
  spaceLabel: string
  periodLabel: string
}

function escapeCsvCell(value: string | number | null | undefined): string {
  const raw = value === null || value === undefined ? '' : String(value)
  // Guard against spreadsheet formula injection
  const safe = /^[=+\-@]/.test(raw) ? "'" + raw : raw
  return `"${safe.replace(/"/g, '""')}"`
}

export function resolveExportBillType(row: ExportableWarrantyRow): BillType {
  return (
    row.receipts?.bill_type ||
    computeBillType({
      filePath: row.receipts?.file_path,
      sellerPanVat: row.receipts?.seller_pan_vat,
      vatAmount: row.receipts?.vat_amount,
    })
  )
}

export type NepalVatBracket = '13%' | '5%' | '0%'

export function detectNepalVatBracket(row: ExportableWarrantyRow): NepalVatBracket {
  const vat = Number(row.receipts?.vat_amount || 0)
  if (vat <= 0) return '0%'
  const { taxable } = getAmounts(row)
  if (taxable > 0) {
    const ratio = vat / taxable
    // Finance Act 2083 (FY 2083/84): 5% reduced VAT (ride-sharing/delivery/electricity) is non-claimable
    if (ratio >= 0.035 && ratio <= 0.075) return '5%'
  }
  return '13%'
}

export function resolveExportVatClaimable(row: ExportableWarrantyRow): boolean {
  if (Boolean(row.receipts?.is_vat_claimable)) return true
  if (detectNepalVatBracket(row) !== '13%') return false
  return computeIsVatClaimable({
    vaultSpace: row.receipts?.vault_space || 'personal',
    sellerPanVat: row.receipts?.seller_pan_vat,
    vatAmount: row.receipts?.vat_amount,
  })
}

export function getZipProofLocation(row: ExportableWarrantyRow): {
  folder: 'VAT_Invoices' | 'PAN_Bills' | 'General_Receipts' | null
  filename: string | null
  zipPath: string
} {
  const filePath = row.receipts?.file_path?.trim()
  if (!filePath) {
    return { folder: null, filename: null, zipPath: 'NO_BILL' }
  }

  const billType = resolveExportBillType(row)
  const folder: 'VAT_Invoices' | 'PAN_Bills' | 'General_Receipts' =
    billType === 'vat_invoice'
      ? 'VAT_Invoices'
      : billType === 'pan_bill'
        ? 'PAN_Bills'
        : 'General_Receipts'

  const ext = filePath.split('.').pop()?.toLowerCase() || 'jpg'
  const safeMerchant = (row.receipts?.merchant_name || 'Receipt')
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 30)
  const panDigits = (row.receipts?.seller_pan_vat || '').replace(/[^0-9]/g, '')
  const panTag = panDigits ? `_PAN${panDigits}` : ''
  const safeDate = row.receipts?.purchase_date || 'undated'
  const filename = `${safeDate}_${safeMerchant}${panTag}_${row.receipt_id.slice(0, 6)}.${ext}`

  return { folder, filename, zipPath: `${folder}/${filename}` }
}

function getAmounts(row: ExportableWarrantyRow): {
  taxable: number
  vat: number
  total: number
} {
  const total = Number(row.receipts?.total_amount ?? 0)
  const vat = Number(row.receipts?.vat_amount ?? 0)
  const taxable =
    row.receipts?.taxable_amount !== undefined && row.receipts?.taxable_amount !== null
      ? Number(row.receipts.taxable_amount)
      : Math.max(0, Number((total - vat).toFixed(2)))
  return { taxable, vat, total }
}

function buildMetadataLines(meta: CaExportMetadata): string[] {
  const lines: string[] = []
  if (meta.businessName?.trim()) {
    lines.push([escapeCsvCell('Business Name'), escapeCsvCell(meta.businessName.trim())].join(','))
  }
  if (meta.businessPanVat?.trim()) {
    lines.push([escapeCsvCell('Business PAN/VAT'), escapeCsvCell(meta.businessPanVat.trim())].join(','))
  }
  lines.push([escapeCsvCell('Scope'), escapeCsvCell(meta.spaceLabel)].join(','))
  lines.push([escapeCsvCell('Fiscal Period'), escapeCsvCell(meta.periodLabel)].join(','))
  lines.push([escapeCsvCell('Exported On'), escapeCsvCell(new Date().toISOString().split('T')[0])].join(','))
  lines.push('')
  return lines
}

export function buildExpenseLedgerCsv(
  items: ExportableWarrantyRow[],
  meta: CaExportMetadata
): string {
  const headers = [
    'Purchase Date (AD)',
    'Purchase Date (BS)',
    'Vault Space',
    'Seller Name',
    'Seller PAN/VAT No',
    'Invoice No',
    'Item Name',
    'Category',
    'Payment Method',
    'Bill Type',
    'Taxable Amount',
    'VAT Amount',
    'Total Amount',
    'Currency',
    'Tax Deductible',
    'VAT Claimable',
    'Reimbursable',
    'Reimbursed Status',
    'Has Proof File',
    'ZIP Proof Path',
    'Serial Number',
    'Warranty Months',
    'Notes',
    'Fiscal Period',
  ]

  const rows = items.map((w) => {
    const { taxable, vat, total } = getAmounts(w)
    const billType = resolveExportBillType(w)
    const vatClaimable = resolveExportVatClaimable(w)
    const proofLoc = getZipProofLocation(w)
    const categoryLabel = getCategoryMeta(normalizeCategory(w.receipts?.category)).label
    const paymentLabel = getPaymentMethodMeta(normalizePaymentMethod(w.receipts?.payment_method)).label
    const billLabel = getBillTypeMeta(billType).label
    const reimbStatus = !w.receipts?.is_reimbursable
      ? 'N/A'
      : w.receipts.reimbursed_at
        ? `Reimbursed (${w.receipts.reimbursed_at.slice(0, 10)})`
        : 'Pending'
    const combinedNotes = [w.notes, w.receipts?.notes]
      .filter((n): n is string => Boolean(n && n.trim()))
      .filter((n, idx, arr) => arr.indexOf(n) === idx)
      .join(' | ')

    return [
      escapeCsvCell(w.receipts?.purchase_date || ''),
      escapeCsvCell(formatBsIso(w.receipts?.purchase_date)),
      escapeCsvCell((w.receipts?.vault_space || 'personal').toUpperCase()),
      escapeCsvCell(w.receipts?.merchant_name || ''),
      escapeCsvCell(w.receipts?.seller_pan_vat || ''),
      escapeCsvCell(w.receipts?.invoice_number || ''),
      escapeCsvCell(w.item_name),
      escapeCsvCell(categoryLabel),
      escapeCsvCell(paymentLabel),
      escapeCsvCell(billLabel),
      taxable,
      vat,
      total,
      escapeCsvCell(w.receipts?.currency || 'NPR'),
      escapeCsvCell(w.receipts?.is_tax_deductible ? 'Yes' : 'No'),
      escapeCsvCell(vatClaimable ? 'Yes' : 'No'),
      escapeCsvCell(w.receipts?.is_reimbursable ? 'Yes' : 'No'),
      escapeCsvCell(reimbStatus),
      escapeCsvCell(w.receipts?.file_path ? 'Yes' : 'No'),
      escapeCsvCell(proofLoc.zipPath),
      escapeCsvCell(w.serial_number || ''),
      w.warranty_months,
      escapeCsvCell(combinedNotes),
      escapeCsvCell(meta.periodLabel),
    ].join(',')
  })

  return '\uFEFF' + [...buildMetadataLines(meta), headers.join(','), ...rows].join('\n')
}

export function buildVatRegisterCsv(
  items: ExportableWarrantyRow[],
  meta: CaExportMetadata
): string {
  // Deduplicate by receipt_id so multi-item bills are not double-counted in VAT Purchase Register
  const uniqueByReceipt = Array.from(
    new Map(
      items
        .filter((w) => w.receipts && (resolveExportBillType(w) === 'vat_invoice' || Number(w.receipts.vat_amount || 0) > 0))
        .map((w) => [w.receipt_id, w])
    ).values()
  )

  const headers = [
    'Purchase Date (AD)',
    'Purchase Date (BS)',
    'Invoice No',
    'Seller Name',
    'Seller PAN/VAT No',
    'Category',
    'Payment Method',
    'VAT Rate',
    'Taxable Amount',
    'VAT Amount',
    'Total Amount',
    'Currency',
    'VAT Claimable',
    'ZIP Proof Path',
  ]

  let sumTaxable = 0
  let sumVat = 0
  let sumTotal = 0

  const rows = uniqueByReceipt.map((w) => {
    const { taxable, vat, total } = getAmounts(w)
    sumTaxable += taxable
    sumVat += vat
    sumTotal += total
    const proofLoc = getZipProofLocation(w)
    return [
      escapeCsvCell(w.receipts?.purchase_date || ''),
      escapeCsvCell(formatBsIso(w.receipts?.purchase_date)),
      escapeCsvCell(w.receipts?.invoice_number || ''),
      escapeCsvCell(w.receipts?.merchant_name || ''),
      escapeCsvCell(w.receipts?.seller_pan_vat || ''),
      escapeCsvCell(getCategoryMeta(normalizeCategory(w.receipts?.category)).label),
      escapeCsvCell(getPaymentMethodMeta(normalizePaymentMethod(w.receipts?.payment_method)).label),
      escapeCsvCell(detectNepalVatBracket(w)),
      taxable,
      vat,
      total,
      escapeCsvCell(w.receipts?.currency || 'NPR'),
      escapeCsvCell(resolveExportVatClaimable(w) ? 'Yes' : 'No'),
      escapeCsvCell(proofLoc.zipPath),
    ].join(',')
  })

  const totalsRow = [
    escapeCsvCell('TOTAL'),
    '',
    '',
    escapeCsvCell(`${uniqueByReceipt.length} VAT bills`),
    '',
    '',
    '',
    '',
    Number(sumTaxable.toFixed(2)),
    Number(sumVat.toFixed(2)),
    Number(sumTotal.toFixed(2)),
    '',
    '',
    '',
  ].join(',')

  return '\uFEFF' + [...buildMetadataLines(meta), headers.join(','), ...rows, totalsRow].join('\n')
}

export function buildCaSummaryText(
  items: ExportableWarrantyRow[],
  meta: CaExportMetadata
): string {
  const uniqueReceipts = Array.from(
    new Map(items.filter((w) => w.receipts).map((w) => [w.receipt_id, w])).values()
  )

  let totalSpend = 0
  let totalTaxable = 0
  let totalVat = 0
  let claimableVat = 0
  let pendingReimb = 0
  let vatInvoices = 0
  let panBills = 0
  let generalReceipts = 0
  let unbilled = 0

  for (const w of uniqueReceipts) {
    const { taxable, vat, total } = getAmounts(w)
    const bt = resolveExportBillType(w)
    totalSpend += total
    totalTaxable += taxable
    totalVat += vat
    if (resolveExportVatClaimable(w)) claimableVat += vat
    if (w.receipts?.is_reimbursable && !w.receipts?.reimbursed_at) pendingReimb += total
    if (bt === 'vat_invoice') vatInvoices += 1
    else if (bt === 'pan_bill') panBills += 1
    else if (bt === 'general_receipt') generalReceipts += 1
    else unbilled += 1
  }

  return [
    'RECEIPTVAULT - ACCOUNTANT / CA TAX PACK SUMMARY',
    '================================================',
    `Business Name     : ${meta.businessName?.trim() || 'Not configured'}`,
    `Business PAN/VAT  : ${meta.businessPanVat?.trim() || 'Not configured'}`,
    `Scope             : ${meta.spaceLabel}`,
    `Fiscal Period     : ${meta.periodLabel}`,
    `Generated On      : ${new Date().toISOString().split('T')[0]}`,
    '',
    'FINANCIAL TOTALS (DEDUPLICATED PER RECEIPT)',
    '------------------------------------------------',
    `Unique Receipts   : ${uniqueReceipts.length}`,
    `Total Spend       : NPR ${totalSpend.toFixed(2)}`,
    `Taxable Subtotal  : NPR ${totalTaxable.toFixed(2)}`,
    `Total VAT         : NPR ${totalVat.toFixed(2)}`,
    `Claimable 13% VAT : NPR ${claimableVat.toFixed(2)}`,
    `Pending Reimb.    : NPR ${pendingReimb.toFixed(2)}`,
    '',
    'PROOF FOLDER BREAKDOWN',
    '------------------------------------------------',
    `VAT_Invoices/     : ${vatInvoices}`,
    `PAN_Bills/        : ${panBills}`,
    `General_Receipts/ : ${generalReceipts}`,
    `Unbilled (No PDF) : ${unbilled}`,
    '',
    'INCLUDED FILES',
    '------------------------------------------------',
    '- 01_Expense_Ledger.csv       (Full itemized ledger with ZIP proof paths)',
    '- 02_VAT_Purchase_Register.csv (Deduplicated VAT invoices & totals row)',
    '- VAT_Invoices/               (9-digit PAN + 13% VAT proofs)',
    '- PAN_Bills/                  (9-digit PAN non-VAT proofs)',
    '- General_Receipts/           (General receipts & warranty bills)',
  ].join('\n')
}
