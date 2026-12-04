CREATE TABLE IF NOT EXISTS ai_feature_usage (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  usage_day TEXT NOT NULL,
  feature TEXT NOT NULL,
  usage_count INTEGER NOT NULL DEFAULT 0 CHECK (usage_count >= 0),
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, usage_day, feature)
);
CREATE INDEX IF NOT EXISTS idx_ai_feature_usage_user_day
  ON ai_feature_usage(user_id, usage_day);
