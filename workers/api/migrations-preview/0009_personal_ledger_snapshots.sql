-- Durable personal ledger snapshots with optimistic concurrency and deletion tombstones.
CREATE TABLE IF NOT EXISTS personal_ledger_snapshots (
  workspace_id TEXT PRIMARY KEY REFERENCES workspaces(id) ON DELETE CASCADE,
  owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  revision INTEGER NOT NULL DEFAULT 1,
  data_json TEXT NOT NULL DEFAULT '{"accounts":[],"transactions":[],"deletedAccountIds":[],"deletedTransactionIds":[]}',
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_personal_ledger_snapshots_owner
  ON personal_ledger_snapshots(owner_id, updated_at);
