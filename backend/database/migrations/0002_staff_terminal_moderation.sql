PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS access_restrictions (
    user_id TEXT PRIMARY KEY,
    restriction_type TEXT NOT NULL CHECK (restriction_type IN ('BAN', 'TIMEOUT')),
    expires_at INTEGER,
    reason TEXT NOT NULL DEFAULT '',
    created_by TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (created_by) REFERENCES users(id)
);

CREATE INDEX IF NOT EXISTS idx_access_restrictions_expiry
ON access_restrictions(restriction_type, expires_at);
