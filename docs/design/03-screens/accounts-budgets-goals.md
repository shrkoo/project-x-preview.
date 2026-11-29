# Accounts, budgets and goals

Routes: `/personal/accounts`, `/personal/accounts/:id`, `/personal/budgets`, `/personal/budgets/:id`, `/personal/goals`, `/personal/goals/:id`.

Accounts show ledger-derived balance, type, currency and dated opening-balance event. Budgets include category, period, limit, currency, rollover and alerts. Goals include target, target date, currency, linked account and contributions.

States: loading skeleton; empty state explains first setup; errors retry without losing form; offline read-only cached state with stale label; no-permission for removed account/workspace; long names wrap; RTL/LTR charts and currency; light/dark; 360/412 cards stack and action sheets scroll. Progress never combines currencies without an explicit rate basis.