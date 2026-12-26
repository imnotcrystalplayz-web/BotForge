
PRAGMA foreign_keys = ON;

-- =========================================================
-- BOTFORGE. APP DISCUSSIONS
-- =========================================================

-- Comments and nested replies.
CREATE TABLE IF NOT EXISTS app_comments (
    id TEXT PRIMARY KEY,
    app_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    parent_comment_id TEXT,
    content TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    updated_at INTEGER,

    FOREIGN KEY (app_id)
        REFERENCES apps(id)
        ON DELETE CASCADE,

    FOREIGN KEY (user_id)
        REFERENCES users(id)
        ON DELETE CASCADE,

    FOREIGN KEY (parent_comment_id)
        REFERENCES app_comments(id)
        ON DELETE CASCADE
);

-- Upvotes and downvotes.
CREATE TABLE IF NOT EXISTS app_comment_votes (
    id TEXT PRIMARY KEY,
    comment_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    vote INTEGER NOT NULL
        CHECK (vote IN (-1, 1)),
    created_at INTEGER NOT NULL,

    UNIQUE (comment_id, user_id),

    FOREIGN KEY (comment_id)
        REFERENCES app_comments(id)
        ON DELETE CASCADE,

    FOREIGN KEY (user_id)
        REFERENCES users(id)
        ON DELETE CASCADE
);

-- Indexes for faster discussion loading.
CREATE INDEX IF NOT EXISTS idx_app_comments_app
ON app_comments(app_id, created_at);

CREATE INDEX IF NOT EXISTS idx_app_comments_parent
ON app_comments(parent_comment_id);

CREATE INDEX IF NOT EXISTS idx_app_comments_user
ON app_comments(user_id);

CREATE INDEX IF NOT EXISTS idx_app_comment_votes_comment
ON app_comment_votes(comment_id);

CREATE INDEX IF NOT EXISTS idx_app_comment_votes_user
ON app_comment_votes(user_id);
