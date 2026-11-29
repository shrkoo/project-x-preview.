# 15 — QA plan

## Coverage matrix
Test at minimum:
- Countries: Iran, US, UAE, UK, Germany, Canada, Norway, India; expand for each supported tax/accounting jurisdiction.
- Languages: Persian and English at launch; additional locales when shipped.
- Calendars: Gregorian, Persian/Jalali, supported Islamic variants.
- Digits: Latin, Persian, Arabic.
- Themes: light, dark, system.
- Widths: 360px, 412px, tablet and desktop.
- Network: online, offline, high latency, intermittent, API 5xx and provider timeout.
- Roles: Owner, Admin, Accountant, Bookkeeper, Sales, Viewer, External auditor.
- Currency: zero/2/3-decimal examples; IRR and Toman display; multi-currency and ambiguous IRR markets.

## Per-screen acceptance
For every route, assert loading, empty, error, offline, no-permission, long text, RTL/LTR, light/dark, 360 and 412. Keyboard and screen reader coverage; focus trap and return for dialogs; no horizontal page overflow.

## Functional and financial tests
- Amount parsing and formatting preserve exact integer minor units.
- Display currency changes do not mutate historical transaction values.
- Transfers do not affect income/expense.
- Budget aggregation respects date, category, currency and transaction status.
- FX snapshot immutable and includes market/source/timestamp.
- Journal balances; reversal links original; closed periods block posting.
- Invoice issue is atomic and numbering gap-free where configured; issued snapshot immutable.
- Payment webhook replay and duplicate API requests are idempotent.
- AR/AP aging, P&L, balance sheet and cash flow reconcile against ledger fixtures.
- Export/restore integrity and tenant scope verified.

## Security and accessibility
Tenant isolation/IDOR; role escalation; CSRF/XSS/SQL injection; upload validation; secret scanning; signed URL expiry; webhook signatures and replay; privacy deletion; app lock recovery. WCAG 2.2 AA: contrast, keyboard, focus visibility, target size, labels, error identification, reflow, zoom, reduced motion.

## Performance budgets (initial targets)
LCP <=2.5s p75 on representative mobile; INP <=200ms p75; CLS <=0.1 p75; route JS budget agreed after baseline; API p95 target <500ms for normal reads under expected load. Measure real-world; targets are not claims of current performance.

## Definition of Done
Every inventory row in milestone has passing E2E; no dead buttons; no hard-coded user-facing strings; all states handled; RTL/LTR, themes and mobile widths pass; CI green; Cloudflare preview green and verified; changelog and rollback note supplied. Do not claim tests or preview green without evidence.