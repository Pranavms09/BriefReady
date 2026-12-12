-- Client Answer Link (2026-12-12). Run once on databases created before these columns.
ALTER TABLE reviews ADD COLUMN share_token_hash TEXT;
ALTER TABLE reviews ADD COLUMN share_expires_at TEXT;
ALTER TABLE reviews ADD COLUMN new_answers INTEGER NOT NULL DEFAULT 0;
CREATE UNIQUE INDEX IF NOT EXISTS idx_reviews_share ON reviews(share_token_hash);
