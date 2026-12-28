CREATE TABLE IF NOT EXISTS project_likes (
  project_id TEXT NOT NULL,
  visitor_id TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (project_id, visitor_id)
);

CREATE TABLE IF NOT EXISTS project_comments (
  id BIGSERIAL PRIMARY KEY,
  project_id TEXT NOT NULL,
  visitor_id TEXT NOT NULL,
  display_name TEXT NOT NULL,
  message TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS project_comments_recent_idx
  ON project_comments (project_id, created_at DESC);

CREATE INDEX IF NOT EXISTS project_comments_visitor_recent_idx
  ON project_comments (visitor_id, created_at DESC);
