# 03 — Screen specifications: business workspaces

Routes: `/business`, company creation, customers, vendors, invoices, invoice detail, payments, chart of accounts, journal, reports and tax.

## Business home and company switcher
Display legal/display company name, country, base currency, fiscal year and current role. Switching company invalidates company-scoped caches and reloads permissions. Company creation collects legal name, trade name, country, tax ID (country-specific validation state), address, fiscal year, timezone, base currency and invoice locale. Tax ID may be marked unverified where no trusted registry integration exists.

## Customers and vendors
Search, filter, create, edit, archive, contact details, billing address, tax ID and payment terms. Records are company-scoped. Duplicate detection warns but does not merge automatically. Country-specific tax ID validation returns valid/invalid/unverified with reason and source timestamp.

## Invoices
Draft -> issued -> partially paid -> paid; issued invoices cannot be edited/deleted. Corrections use void/credit note according to jurisdiction. Invoice issue operation allocates a gap-free number transactionally under company/year/series lock, records immutable rendered snapshot, lines, taxes, currency, rate source and issue timestamp. Sending is a separate operation. PDF/print layout supports localized legal fields and RTL.

## Payments and receipts
Record actual receipt/payment as a separate event, with amount, currency, date, method, reference, fee and linked invoice. Partial payments supported. Overpayment behavior is explicitly configured; unapplied amount becomes customer credit only when permitted. Receipts have unique IDs and immutable audit trail.

## Ledger and chart of accounts
Account hierarchy, account type, normal balance, code, active state and tax mapping. Journal entries are double-entry, balanced per currency/base-currency policy and immutable after posting. Corrections are reversing/adjusting entries. Trial balance must reconcile debits and credits.

## Reports
P&L, balance sheet, cash flow, trial balance, general ledger, AR/AP aging, tax summary. Every report states company, period, basis (cash/accrual), currency, FX policy, generated timestamp and filters. Drill-down links to source journal lines with authorization checks.

## Required states (all routes)
- Loading: table skeleton with stable columns; no shifting action positions.
- Empty: no customers/invoices/accounts/entries; explain setup dependency and primary next action.
- Error: preserve draft and filter state; report stale data explicitly.
- Offline: read-only cached reports with stale timestamp; block issue/post/pay actions offline.
- No permission: role-specific read-only or denial state; never leak another company's records.
- Long text: legal names, addresses and item descriptions wrap in PDFs and UI; row overflow menu remains reachable.
- RTL/LTR: invoice preview and reports mirror correctly; account codes, tax IDs and amounts retain LTR/bidi isolation.
- Light/dark: printed/PDF output remains high-contrast and independent of app theme.
- 360/412: responsive table cards or horizontal table scroller with clear affordance; critical action stays reachable.