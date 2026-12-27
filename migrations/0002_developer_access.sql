-- BotForge developer access and request moderation.
CREATE TABLE IF NOT EXISTS developer_requests (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  full_name TEXT NOT NULL,
  reason TEXT NOT NULL,
  skills TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','accepted','declined')),
  reviewed_by TEXT,
  review_message TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  reviewed_at INTEGER,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (reviewed_by) REFERENCES users(id)
);
CREATE INDEX IF NOT EXISTS idx_developer_requests_user ON developer_requests(user_id, created_at);
CREATE INDEX IF NOT EXISTS idx_developer_requests_status ON developer_requests(status, created_at);

CREATE TABLE IF NOT EXISTS developer_roles (
  user_id TEXT PRIMARY KEY,
  assigned_by TEXT,
  created_at INTEGER NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (assigned_by) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS developer_request_blocks (
  user_id TEXT PRIMARY KEY,
  blocked_by TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (blocked_by) REFERENCES users(id)
);
CREATE INDEX IF NOT EXISTS idx_developer_request_blocks_expiry ON developer_request_blocks(expires_at);

CREATE TABLE IF NOT EXISTS developer_role_authorizations (
  user_id TEXT PRIMARY KEY,
  discord_id TEXT NOT NULL,
  authorized_at INTEGER NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS developer_role_oauth_states (
  state TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_developer_role_oauth_expiry ON developer_role_oauth_states(expires_at);
