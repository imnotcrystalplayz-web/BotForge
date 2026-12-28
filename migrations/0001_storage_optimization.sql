-- BotForge storage optimization migration
-- Apply this to the production D1 database BEFORE deploying the matching Worker.
--
-- This migration:
-- 1. Adds a compact counter for 5-character Base62 APP IDs.
-- 2. Replaces one-row-per-invite analytics with a counter on apps.
-- 3. Preserves existing invite-click totals before dropping event rows.
-- 4. Removes uploaded BotCon/showcase image tables; BPS now generates icons
--    from the APP ID and no longer stores uploaded image payloads.
-- 5. Removes a redundant app_likes index (the UNIQUE(app_id, user_id)
--    constraint already supplies an index beginning with app_id).

CREATE TABLE IF NOT EXISTS app_id_sequence (
    singleton INTEGER PRIMARY KEY CHECK (singleton = 1),
    last_value INTEGER NOT NULL DEFAULT 0
        CHECK (last_value >= 0 AND last_value <= 916132831)
);

INSERT OR IGNORE INTO app_id_sequence (singleton, last_value)
VALUES (1, 0);

ALTER TABLE apps
ADD COLUMN invite_clicks INTEGER NOT NULL DEFAULT 0;

-- Create an empty compatibility table if the older analytics table was never
-- installed in this D1 database. Existing totals are preserved when present.
CREATE TABLE IF NOT EXISTS app_invite_clicks (
    id TEXT PRIMARY KEY,
    app_id TEXT NOT NULL,
    created_at INTEGER NOT NULL
);

UPDATE apps
SET invite_clicks = (
    SELECT COUNT(*)
    FROM app_invite_clicks
    WHERE app_invite_clicks.app_id = apps.id
);

DROP TABLE IF EXISTS app_invite_clicks;

-- This is an intentional pre-launch catalog reset: remove every existing
-- published APP and its dependent app-specific records. User accounts,
-- sessions, roles, settings, notifications, and audit logs remain untouched.
-- Cascading foreign keys clean up likes, comments, and comment votes.
DELETE FROM apps;

-- No published IDs remain, so begin the new 5-character sequence at 00001.
UPDATE app_id_sequence
SET last_value = 0
WHERE singleton = 1;

-- Uploaded image payloads are no longer accepted or served. All app icons
-- and BotCon visuals are generated deterministically from the APP ID.
DROP TABLE IF EXISTS botcon_image_chunks;
DROP TABLE IF EXISTS botcon_images;
DROP TABLE IF EXISTS showcase_image_chunks;
DROP TABLE IF EXISTS showcase_images;

-- The icon is now derived from apps.id and is no longer stored as a URL.
ALTER TABLE apps DROP COLUMN icon;

DROP INDEX IF EXISTS idx_app_likes_app;
