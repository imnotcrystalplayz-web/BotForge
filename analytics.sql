
-- =========================================================
-- BOTFORGE. APP ANALYTICS
-- =========================================================

-- Records every tracked APP invitation click.
CREATE TABLE IF NOT EXISTS app_invite_clicks (
    id TEXT PRIMARY KEY,
    app_id TEXT NOT NULL,
    created_at INTEGER NOT NULL,

    FOREIGN KEY (app_id)
        REFERENCES apps(id)
        ON DELETE CASCADE
);

-- One like per Discord account per APP.
CREATE TABLE IF NOT EXISTS app_likes (
    id TEXT PRIMARY KEY,
    app_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    created_at INTEGER NOT NULL,

    UNIQUE (app_id, user_id),

    FOREIGN KEY (app_id)
        REFERENCES apps(id)
        ON DELETE CASCADE,

    FOREIGN KEY (user_id)
        REFERENCES users(id)
        ON DELETE CASCADE
);

-- Analytics indexes.
CREATE INDEX IF NOT EXISTS idx_app_invite_clicks_app
ON app_invite_clicks(app_id);

CREATE INDEX IF NOT EXISTS idx_app_likes_app
ON app_likes(app_id);

CREATE INDEX IF NOT EXISTS idx_app_likes_user
ON app_likes(user_id);
