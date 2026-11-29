# Ledger, chart of accounts and reports

Routes: `/business/chart-of-accounts`, `/business/journal`, `/business/reports`, `/business/tax`. Chart hierarchy, journal entry drilldown and P&L, balance sheet, cash flow, trial balance, GL, AR/AP aging and tax summary. Every report states basis, currency, FX policy, period and generated time.

States: loading table skeleton; empty setup message; error preserves report filters; offline cached report is stale/read-only; no-permission hides financial statements or drilldown; long account names wrap; RTL/LTR numeric columns remain consistently aligned; light/dark tables maintain contrast; 360/412 use card rows or explicit horizontal scroller. Trial balance must show reconciliation status.