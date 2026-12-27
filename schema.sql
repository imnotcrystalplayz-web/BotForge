
PRAGMA foreign_keys = ON;

-- =========================================
-- BOTFORGE DATABASE SCHEMA
-- =========================================

-- 1. USERS
CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    discord_id TEXT NOT NULL UNIQUE,
    username TEXT NOT NULL,
    global_name TEXT,
    avatar TEXT,
    display_name TEXT,
    profile_visibility TEXT NOT NULL DEFAULT 'public'
        CHECK (profile_visibility IN ('public', 'private')),
    show_online INTEGER NOT NULL DEFAULT 1
        CHECK (show_online IN (0, 1)),
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
);

-- 2. SESSIONS
CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    expires_at INTEGER NOT NULL,
    created_at INTEGER NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id)
        ON DELETE CASCADE
);

-- 3. OAUTH STATES
CREATE TABLE IF NOT EXISTS oauth_states (
    state TEXT PRIMARY KEY,
    expires_at INTEGER NOT NULL
);

-- 4. PUBLISHED APPS
CREATE TABLE IF NOT EXISTS apps (
    id TEXT PRIMARY KEY,
    owner_id TEXT NOT NULL,
    name TEXT NOT NULL,
    invite_url TEXT NOT NULL,
    description TEXT DEFAULT '',
    category TEXT NOT NULL,
    cost TEXT NOT NULL,
    app_usage TEXT NOT NULL DEFAULT 'server_bot',
    optional_category TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'published',
    icon TEXT,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    FOREIGN KEY (owner_id) REFERENCES users(id)
);

-- 5. APP SUBMISSIONS
CREATE TABLE IF NOT EXISTS submissions (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    app_name TEXT NOT NULL,
    invite_url TEXT NOT NULL,
    description TEXT DEFAULT '',
    category TEXT NOT NULL,
    cost TEXT NOT NULL,
    app_usage TEXT NOT NULL DEFAULT 'server_bot',
    optional_category TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'accepted', 'declined')),
    reviewed_by TEXT,
    review_message TEXT,
    created_at INTEGER NOT NULL,
    reviewed_at INTEGER,
    FOREIGN KEY (user_id) REFERENCES users(id),
    FOREIGN KEY (reviewed_by) REFERENCES users(id)
);

-- 6. BOTCON IMAGE METADATA
CREATE TABLE IF NOT EXISTS botcon_images (
    id TEXT PRIMARY KEY,
    submission_id TEXT NOT NULL UNIQUE,
    user_id TEXT NOT NULL,
    source_type TEXT NOT NULL
        CHECK (source_type IN ('upload', 'pfpic')),
    mime_type TEXT,
    resolution INTEGER NOT NULL
        CHECK (resolution IN (64, 128, 256, 512)),
    width INTEGER NOT NULL,
    height INTEGER NOT NULL,
    original_name TEXT,
    byte_length INTEGER NOT NULL DEFAULT 0,
    avatar_url TEXT,
    created_at INTEGER NOT NULL,
    FOREIGN KEY (submission_id) REFERENCES submissions(id)
        ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(id)
        ON DELETE CASCADE
);

-- 7. BOTCON IMAGE DATA CHUNKS
CREATE TABLE IF NOT EXISTS botcon_image_chunks (
    image_id TEXT NOT NULL,
    chunk_index INTEGER NOT NULL,
    data TEXT NOT NULL,
    PRIMARY KEY (image_id, chunk_index),
    FOREIGN KEY (image_id) REFERENCES botcon_images(id)
        ON DELETE CASCADE
);

-- 8. SHOWCASING IMAGE METADATA
CREATE TABLE IF NOT EXISTS showcase_images (
    id TEXT PRIMARY KEY,
    submission_id TEXT NOT NULL UNIQUE,
    user_id TEXT NOT NULL,
    source_type TEXT NOT NULL
        CHECK (source_type = 'upload'),
    mime_type TEXT NOT NULL,
    resolution INTEGER NOT NULL
        CHECK (resolution IN (64, 128, 256, 512)),
    width INTEGER NOT NULL,
    height INTEGER NOT NULL,
    original_name TEXT,
    byte_length INTEGER NOT NULL DEFAULT 0,
    avatar_url TEXT,
    created_at INTEGER NOT NULL,
    FOREIGN KEY (submission_id) REFERENCES submissions(id)
        ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(id)
        ON DELETE CASCADE
);

-- 9. SHOWCASING IMAGE DATA CHUNKS
CREATE TABLE IF NOT EXISTS showcase_image_chunks (
    image_id TEXT NOT NULL,
    chunk_index INTEGER NOT NULL,
    data TEXT NOT NULL,
    PRIMARY KEY (image_id, chunk_index),
    FOREIGN KEY (image_id) REFERENCES showcase_images(id)
        ON DELETE CASCADE
);

-- 10. STAFF ROLES
CREATE TABLE IF NOT EXISTS roles (
    user_id TEXT PRIMARY KEY,
    role TEXT NOT NULL
        CHECK (role IN ('ADMIN', 'MOD')),
    assigned_by TEXT,
    created_at INTEGER NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id)
        ON DELETE CASCADE,
    FOREIGN KEY (assigned_by) REFERENCES users(id)
);

-- 11. NOTIFICATIONS
CREATE TABLE IF NOT EXISTS notifications (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    is_read INTEGER NOT NULL DEFAULT 0
        CHECK (is_read IN (0, 1)),
    created_at INTEGER NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id)
        ON DELETE CASCADE
);

-- 12. AUDIT LOGS
CREATE TABLE IF NOT EXISTS audit_logs (
    id TEXT PRIMARY KEY,
    actor_id TEXT,
    action TEXT NOT NULL,
    target_id TEXT,
    details TEXT NOT NULL DEFAULT '{}',
    created_at INTEGER NOT NULL,
    FOREIGN KEY (actor_id) REFERENCES users(id)
);

-- 13. WEBSITE SETTINGS
CREATE TABLE IF NOT EXISTS site_settings (
    setting_key TEXT PRIMARY KEY,
    setting_value TEXT NOT NULL,
    updated_by TEXT,
    updated_at INTEGER NOT NULL,
    FOREIGN KEY (updated_by) REFERENCES users(id)
);

-- 14. ACCOUNT DELETION REQUESTS
CREATE TABLE IF NOT EXISTS account_deletion_requests (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    reason TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'pending'
        CHECK (
            status IN (
                'pending',
                'approved',
                'rejected',
                'cancelled'
            )
        ),
    created_at INTEGER NOT NULL,
    reviewed_at INTEGER,
    reviewed_by TEXT,
    FOREIGN KEY (user_id) REFERENCES users(id)
        ON DELETE CASCADE,
    FOREIGN KEY (reviewed_by) REFERENCES users(id)
);

-- =========================================
-- INDEXES
-- =========================================

-- Sessions
CREATE INDEX IF NOT EXISTS idx_sessions_user_id
ON sessions(user_id);

CREATE INDEX IF NOT EXISTS idx_sessions_expires_at
ON sessions(expires_at);

-- OAuth
CREATE INDEX IF NOT EXISTS idx_oauth_states_expires_at
ON oauth_states(expires_at);

-- Apps
CREATE INDEX IF NOT EXISTS idx_apps_status
ON apps(status);

CREATE INDEX IF NOT EXISTS idx_apps_category
ON apps(category);

CREATE INDEX IF NOT EXISTS idx_apps_created_at
ON apps(created_at);

CREATE INDEX IF NOT EXISTS idx_apps_owner_id
ON apps(owner_id);

-- Submissions
CREATE INDEX IF NOT EXISTS idx_submissions_status
ON submissions(status);

CREATE INDEX IF NOT EXISTS idx_submissions_user_id
ON submissions(user_id);

CREATE INDEX IF NOT EXISTS idx_submissions_created_at
ON submissions(created_at);

-- BotCon images
CREATE INDEX IF NOT EXISTS idx_botcon_images_submission
ON botcon_images(submission_id);

CREATE INDEX IF NOT EXISTS idx_botcon_images_user
ON botcon_images(user_id);

-- BotCon chunks
CREATE INDEX IF NOT EXISTS idx_botcon_chunks_image
ON botcon_image_chunks(image_id, chunk_index);

-- Showcasing images
CREATE INDEX IF NOT EXISTS idx_showcase_images_submission
ON showcase_images(submission_id);

CREATE INDEX IF NOT EXISTS idx_showcase_images_user
ON showcase_images(user_id);

-- Showcasing chunks
CREATE INDEX IF NOT EXISTS idx_showcase_chunks_image
ON showcase_image_chunks(image_id, chunk_index);

-- Roles
CREATE INDEX IF NOT EXISTS idx_roles_role
ON roles(role);

-- Notifications
CREATE INDEX IF NOT EXISTS idx_notifications_user_created
ON notifications(user_id, created_at);

CREATE INDEX IF NOT EXISTS idx_notifications_user_read
ON notifications(user_id, is_read);

-- Audit logs
CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at
ON audit_logs(created_at);

CREATE INDEX IF NOT EXISTS idx_audit_logs_action
ON audit_logs(action);

-- Account deletion requests
CREATE UNIQUE INDEX IF NOT EXISTS idx_one_pending_deletion_per_user
ON account_deletion_requests(user_id)
WHERE status = 'pending';

CREATE INDEX IF NOT EXISTS idx_deletion_requests_status
ON account_deletion_requests(status);

CREATE INDEX IF NOT EXISTS idx_deletion_requests_user
ON account_deletion_requests(user_id);

-- 15. DEVELOPER APPLICATIONS AND ACCESS
CREATE TABLE IF NOT EXISTS developer_requests (
    id TEXT PRIMARY KEY, user_id TEXT NOT NULL, full_name TEXT NOT NULL,
    reason TEXT NOT NULL, skills TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined')),
    reviewed_by TEXT, review_message TEXT NOT NULL DEFAULT '',
    created_at INTEGER NOT NULL, reviewed_at INTEGER,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (reviewed_by) REFERENCES users(id)
);
CREATE INDEX IF NOT EXISTS idx_developer_requests_user ON developer_requests(user_id, created_at);
CREATE INDEX IF NOT EXISTS idx_developer_requests_status ON developer_requests(status, created_at);

CREATE TABLE IF NOT EXISTS developer_roles (
    user_id TEXT PRIMARY KEY, assigned_by TEXT, created_at INTEGER NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (assigned_by) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS developer_request_blocks (
    user_id TEXT PRIMARY KEY, blocked_by TEXT NOT NULL, created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (blocked_by) REFERENCES users(id)
);
CREATE INDEX IF NOT EXISTS idx_developer_request_blocks_expiry ON developer_request_blocks(expires_at);

CREATE TABLE IF NOT EXISTS developer_role_authorizations (
    user_id TEXT PRIMARY KEY, discord_id TEXT NOT NULL, authorized_at INTEGER NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS developer_role_oauth_states (
    state TEXT PRIMARY KEY, user_id TEXT NOT NULL, expires_at INTEGER NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_developer_role_oauth_expiry ON developer_role_oauth_states(expires_at);
