# 03 — Screen specifications: personal finance

Routes: `/personal`, transactions list/new/detail, accounts list/detail, budgets list/detail, goals list/detail, analytics.

## Personal home
Purpose: at-a-glance balance, cashflow, recent activity, budget/goal progress and quick add. Components: workspace switcher, balance card with currency and as-of context, income/expense summary, recent transaction list, budget/goal previews, bottom navigation and central AI action. AI suggestions are explanatory and require confirmation before any write.

## Transactions
List supports search, date range, kind, account, category and currency filters; stable sorting; pagination/cursor; export. Detail shows original amount/currency, account, category, note, attachments, creation/update audit metadata and stored FX snapshot if present. Edit is limited to unposted personal entries; deletion follows reversible archive/reversal rules.

## Transaction form
Expense/income/transfer modes; integer minor-unit amount; explicit currency; transaction date; account; category; optional note/attachment; recurring schedule if supported. Transfer requires distinct source and destination accounts and creates balanced account movements, not income/expense. Save uses idempotency key. Do not silently alter original amount or currency.

## Accounts
Account types: cash, bank, card, wallet, savings, receivable/other asset and liability where supported. Opening balance is an explicit dated event. Account detail shows ledger-derived balance, not a separately editable cached truth.

## Budgets and goals
Budget has category/group, period, limit, currency, rollover policy and alert thresholds. Goal has target amount/currency, target date, linked contribution accounts and progress. Progress must disclose currency and calculation basis.

## Analytics
Cashflow, category breakdown, net worth and budget progress; filters by date, account and currency. Multi-currency totals must either remain grouped by currency or explicitly state rate source/date and conversion policy. No fabricated single IRR rate.

## Required states (all routes)
- Loading: skeleton rows/cards; charts show reserved frame and loading label.
- Empty: contextual first-use explanation and one primary create action.
- Error: retryable data banner; preserve filters and draft form data.
- Offline: label cached/stale data with last-sync time; queue writes only if explicitly supported and idempotent; otherwise disable submit with explanation.
- No permission: hide unauthorized actions; denied detail uses non-leaking state.
- Long text: wrap notes/category/account names; truncate only with accessible full text.
- RTL/LTR: chart axes, legends, dates and directional navigation mirror correctly; numbers use bidi isolation.
- Light/dark: chart palette meets contrast; semantic positive/negative also use labels/icons.
- 360/412: cards stack, filter sheets scroll, forms avoid horizontal overflow, touch targets >=44 CSS px.