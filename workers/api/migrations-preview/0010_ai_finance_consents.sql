-- One durable finance-sharing choice per authenticated account, isolated by user_id.
CREATE TABLE IF NOT EXISTS ai_finance_consents (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  allowed INTEGER NOT NULL CHECK (allowed IN (0, 1)),
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
