CREATE TABLE IF NOT EXISTS app_users (
  id TEXT PRIMARY KEY CHECK (id = 'owner'),
  email TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  shop_name TEXT NOT NULL DEFAULT 'OUTLUK',
  password_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS owner_workspaces (
  owner_id TEXT PRIMARY KEY REFERENCES app_users(id) ON DELETE CASCADE,
  data JSONB NOT NULL,
  revision BIGINT NOT NULL DEFAULT 1 CHECK (revision > 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS login_rate_limits (
  key_hash TEXT PRIMARY KEY,
  attempts INTEGER NOT NULL DEFAULT 0,
  window_started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  blocked_until TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS owner_workspaces_updated_at_idx ON owner_workspaces(updated_at);
