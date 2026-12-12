-- Change Tracking and brief versions (2026-12-12). Run once on databases created before these.
ALTER TABLE points ADD COLUMN change TEXT CHECK (change IN ('new','changed','unchanged','removed'));
ALTER TABLE points ADD COLUMN old_quote TEXT;
CREATE TABLE IF NOT EXISTS brief_versions (
    review_id TEXT NOT NULL REFERENCES reviews(id) ON DELETE CASCADE,
    id INTEGER NOT NULL,
    brief TEXT NOT NULL,
    reason TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (review_id, id)
);
