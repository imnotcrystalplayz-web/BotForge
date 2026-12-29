-- BFDM account IDs, activity events, app seeds, and Discord message state.
PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS bfdm_account_sequence (singleton INTEGER PRIMARY KEY CHECK (singleton = 1), last_value INTEGER NOT NULL DEFAULT 0 CHECK (last_value >= 0 AND last_value <= 916132831));
INSERT OR IGNORE INTO bfdm_account_sequence (singleton, last_value) VALUES (1, 0);
CREATE TABLE IF NOT EXISTS bfdm_account_ids (user_id TEXT PRIMARY KEY, account_id TEXT NOT NULL UNIQUE, created_at INTEGER NOT NULL, FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE);
CREATE TABLE IF NOT EXISTS bfdm_account_activity (user_id TEXT PRIMARY KEY, login_count INTEGER NOT NULL DEFAULT 0, FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE);
CREATE TABLE IF NOT EXISTS bfdm_account_events (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, account_id TEXT NOT NULL, event_type TEXT NOT NULL CHECK (event_type IN ('SIGNUP', 'LOGIN')), display_name TEXT NOT NULL, username TEXT NOT NULL, discord_id TEXT NOT NULL, login_count INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL, delivered_at INTEGER, FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE);
CREATE INDEX IF NOT EXISTS idx_bfdm_account_events_pending ON bfdm_account_events(delivered_at, created_at);
CREATE TABLE IF NOT EXISTS bfdm_app_records (app_id TEXT PRIMARY KEY, seed TEXT NOT NULL UNIQUE, discord_message_id TEXT, created_at INTEGER NOT NULL, FOREIGN KEY (app_id) REFERENCES apps(id) ON DELETE CASCADE);
CREATE TABLE IF NOT EXISTS bfdm_state (state_key TEXT PRIMARY KEY, state_value TEXT NOT NULL, updated_at INTEGER NOT NULL);
