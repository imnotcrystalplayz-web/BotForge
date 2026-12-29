# BotForge Shared Memory

BotForge exposes a private shared-memory API backed by all ten configured D1 bindings.

## Storage layout

- `DB` contains the global `shared_memory_index`.
- `DB` through `DB_10` each contain a `shared_memory_entries` shard table.
- New memory keys are assigned deterministically to one of the ten databases using the signed-in user's ID and the memory key.
- The index keeps a searchable canonical copy and the shard ID. Reads search all ten shard tables and merge those results with the global index.
- Records are scoped to the authenticated user's BotForge account. One user cannot read, update, or delete another user's memories.

The Worker creates shard tables lazily on the first shared-memory request. The `0004_shared_memory.sql` migration creates the primary index table on `DB`.

## API

All endpoints require a valid BotForge login session.

### Save or update a memory

`POST /api/shared-memory`

```json
{
  "key": "project-notes",
  "category": "projects",
  "content": "The current project decisions...",
  "tags": ["botforge", "planning"]
}
```

The key is unique per user. Saving the same key updates its existing memory.

### Search and list memories

`GET /api/shared-memory?q=project&category=projects&limit=50`

All query parameters are optional. Search covers the key, category, content, and tags. The limit is capped at 100.

### Delete a memory

`DELETE /api/shared-memory/project-notes`

The key must be URL-encoded when it contains reserved URL characters.

## Consistency

D1 does not provide a transaction spanning multiple databases. The Worker writes the selected shard first and then updates the primary index. Reads search all ten shards as well as the index, so a shard entry remains discoverable if an index update is interrupted. Deletion removes matching entries from all ten shards and the index.
