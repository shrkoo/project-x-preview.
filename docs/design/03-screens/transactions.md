# Transactions list, form and detail

Routes: `/personal/transactions`, `/personal/transactions/new`, `/personal/transactions/:id`. List: search, date/kind/account/category filters, cursor pagination and export. Form: expense/income/transfer, amount, currency, date, account, category, note and attachment. Detail: original amount, currency, date, account, category, note, attachments, FX snapshot and audit metadata.

Transfer requires distinct accounts and is not income/expense. Use integer minor units, explicit currency and idempotent save. Edit/delete rules do not mutate posted business ledger records.

States: loading skeleton; empty filtered/no-data distinction; validation/API errors preserve draft; offline cached list read-only, submit disabled absent offline-write design; no permission is non-leaking; long notes wrap and can expand; RTL/LTR with numeric bidi isolation; light/dark; 360/412 filters in sheet, form scrolls above keyboard, buttons remain reachable.