# 09 — Accounting specification

## Accounting model
Business workspace uses double-entry accrual-capable ledger. Cash-basis reports are derived views, not a separate inconsistent book. Every posted journal entry balances; source events and ledger postings are linked. Use decimal quantity precision and integer currency minor units. Journal entries are immutable after posting; correction is reversing/adjusting entry with reason and actor.

## Chart of accounts
Configurable hierarchy with standard account classes: assets, liabilities, equity, revenue, cost of sales and expenses. Seed jurisdiction-neutral starter template; local statutory mappings are optional overlays, not destructive renumbering. Accounts have code, parent, normal balance, currency policy, tax mapping, active dates and reconciliation flags.

## Fiscal year and periods
Company chooses fiscal year start and timezone at setup. Closed periods require privileged reopen with reason and audit event. Store effective date and UTC posting timestamp separately. Reports state fiscal calendar and timezone.

## Taxes
Tax engine supports VAT/GST, sales tax, withholding and exempt/zero-rated/out-of-scope treatment through effective-dated tax codes. Tax calculation stores jurisdiction, rate, inclusive/exclusive method, rounding rule and source. No universal rate or automatic legal determination. Tax ID verification status visible. Country-specific statutory e-invoicing and filing are out of scope until validated.

## Invoices
Types: sales invoice, credit note, debit note where legally applicable, pro-forma (non-posting), recurring draft. Invoice number sequence is gap-free where law requires and transactionally allocated. Issued invoices are immutable. Void/cancel/credit note must preserve original and create linked corrective records. PDF snapshot stores language, address, tax fields, line/tax totals, currency, FX basis and legal disclaimer.

## FX
RateProvider supports provider, manual and transaction-specific rates. Each transaction snapshot stores exact rate, direction, market label, source, timestamp, entered-by and notes. Distinguish spot, indicative, bank buy/sell, cash buy/sell and user-defined market types. No automatic cross-market aggregation. Rate source/license restrictions apply. Historical reports use transaction-time stored rate or an explicitly selected report-rate policy; disclose it.

## Reports
- Profit & Loss: period, cash/accrual basis, currency, rate policy.
- Balance Sheet: as-of date, equity roll-forward, asset/liability balances.
- Cash Flow: operating/investing/financing classification.
- Trial Balance: all accounts and debit/credit totals; must reconcile.
- General Ledger: account drilldown and source links.
- AR/AP aging: due-date buckets, currency-separated and contact drilldown.
- Tax summary: taxable base, tax code and jurisdiction filters.
- Export: CSV and PDF initially; XLSX after spreadsheet formula-injection controls.

## Reconciliation and invariants
Journal debits equal credits under base-currency rules; subledger AR/AP reconcile to control accounts; invoice total equals line net + taxes - discounts; payment allocations never exceed available balance unless overpayment policy permits; FX conversion precision and rounding are deterministic; void/credit notes preserve audit chain. Block period close if configured reconciliation checks fail.