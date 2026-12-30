CREATE TABLE IF NOT EXISTS project_shares (
  id BIGSERIAL PRIMARY KEY,
  project_id TEXT NOT NULL,
  visitor_id TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS project_shares_recent_idx
  ON project_shares (created_at DESC);

CREATE INDEX IF NOT EXISTS project_shares_visitor_recent_idx
  ON project_shares (visitor_id, created_at DESC);
