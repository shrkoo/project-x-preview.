# Personal home

Route: `/personal`. Header displays active personal workspace and switcher. Main content: net worth/balance cards grouped by currency, income/expense summary, recent transactions, budget/goal progress and quick-add. Center AI action opens an explain/preview assistant; financial mutations require confirmation.

States: loading card/list skeletons; empty first-use actions for account and transaction; error banner with retry; offline cached data marked with last-sync timestamp and writes disabled unless explicitly queued; no permission after workspace removal; long account/category names wrap; RTL/LTR chart and number isolation; light/dark contrast; 360/412 stacked cards and bottom navigation safe area.