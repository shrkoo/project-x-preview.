# 01 — Product brief

## Product promise
Homa AI (هما AI) helps people and small organizations understand, record and act on their financial position with clarity. Persian slogan: «هوشمندی در هر تصمیم مالی»; English: “Intelligence in every financial decision”.

## Personas
1. **Iranian individual:** records income, expenses, transfers, accounts, budgets and savings goals; expects Persian-first RTL, Toman-friendly display, local calendar/digits and low-bandwidth resilience.
2. **Small-business owner / accountant:** manages one or more legal entities, customers, vendors, invoices, payments, double-entry books, tax summaries and financial statements; needs auditability and role separation.
3. **International user:** uses their country, language, timezone, currency and fiscal conventions; expects localized number/date/currency presentation and jurisdiction-specific business fields.

## Goals
- Make everyday personal money tracking fast and trustworthy.
- Provide business-grade accounting primitives without corrupting the ledger.
- Separate personal and company workspaces and isolate data.
- Support multiple currencies with explicit rate provenance and no silent conversion.
- Work in Persian RTL and English LTR, with accessible light/dark modes.
- Make every action discoverable, safe, reversible where appropriate and auditable.

## Non-goals for initial release
- Banking custody, money transmission, lending, brokerage, crypto custody or investment execution.
- Automatic tax filing, legal/tax advice or certification as an accounting/audit firm.
- Unverified bank scraping/open banking.
- Automatically deciding which IRR market rate is correct.
- Silent conversion of historical values when display currency changes.

## Product principles
1. **Trust before cleverness:** explain data provenance, errors, permissions and calculations.
2. **No hidden money movement:** recordkeeping actions are distinct from actual payment collection.
3. **Ledger integrity:** issued documents and posted journal entries are immutable; corrections are compensating records.
4. **Local without lock-in:** locale and provider abstractions are replaceable.
5. **Progressive complexity:** personal flows remain simple; business accounting surfaces deeper controls.
6. **Accessible by default:** keyboard, screen reader, contrast, touch targets and reduced motion.
7. **No dead ends:** every interactive affordance maps to a tested action.

## Success measures
Activation: first account and first transaction; retention: weekly active recording; quality: reconciliation errors, failed saves and duplicate writes; business adoption: issued invoices, recorded payments and balanced trial balance; trust: export completion, support resolution and user-reported calculation clarity.

## Dependencies
A1–A24 in 00-index. Legal entity, payment provider, email provider, FX provider and jurisdictional tax rules remain open decisions, not product assumptions.