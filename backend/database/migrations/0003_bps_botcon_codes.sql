-- BPS custom BotCon image references.
-- Image bytes are chunked across the ten configured D1 shards.
ALTER TABLE apps ADD COLUMN botcon_code TEXT NOT NULL DEFAULT '';
ALTER TABLE submissions ADD COLUMN botcon_code TEXT NOT NULL DEFAULT '';
