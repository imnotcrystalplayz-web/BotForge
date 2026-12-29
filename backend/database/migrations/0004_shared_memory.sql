-- Shared memory index for the ten-shard D1 memory layer.
-- DB is the global index; DB_2 through DB_10 hold shard entries created lazily by the Worker.
CREATE TABLE IF NOT EXISTS shared_memory_index (
    id TEXT PRIMARY KEY,
    owner_id TEXT NOT NULL,
    memory_key TEXT NOT NULL,
    shard_id INTEGER NOT NULL CHECK (shard_id >= 0 AND shard_id < 10),
    category TEXT NOT NULL DEFAULT 'general',
    content TEXT NOT NULL,
    tags_json TEXT NOT NULL DEFAULT '[]',
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    UNIQUE(owner_id, memory_key)
);

CREATE INDEX IF NOT EXISTS idx_shared_memory_index_owner_updated
    ON shared_memory_index(owner_id, updated_at DESC);
