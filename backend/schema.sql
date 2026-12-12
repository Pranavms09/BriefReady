CREATE TABLE IF NOT EXISTS reviews (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    request_text TEXT NOT NULL,
    brief TEXT NOT NULL DEFAULT '',
    brief_edited INTEGER NOT NULL DEFAULT 0,
    share_token_hash TEXT,
    share_expires_at TEXT,
    new_answers INTEGER NOT NULL DEFAULT 0,
    language TEXT NOT NULL DEFAULT 'en',
    script TEXT NOT NULL DEFAULT 'Latin',
    brief_lang TEXT NOT NULL DEFAULT 'en',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS points (
    review_id TEXT NOT NULL REFERENCES reviews(id) ON DELETE CASCADE,
    id INTEGER NOT NULL,
    category TEXT NOT NULL CHECK (category IN
        ('goal','deliverable','feature','constraint','date','responsibility')),
    field TEXT NOT NULL,
    value TEXT NOT NULL,
    label TEXT NOT NULL CHECK (label IN
        ('Confirmed','Unclear','Missing','Needs review')),
    quote TEXT,
    source TEXT NOT NULL DEFAULT 'request' CHECK (source IN
        ('request','client_reply','user_edit')),
    conflict_id INTEGER,
    change TEXT CHECK (change IN ('new','changed','unchanged','removed')),
    old_quote TEXT,
    summary TEXT,
    PRIMARY KEY (review_id, id)
);

CREATE TABLE IF NOT EXISTS questions (
    review_id TEXT NOT NULL REFERENCES reviews(id) ON DELETE CASCADE,
    id INTEGER NOT NULL,
    point_id INTEGER,
    text TEXT NOT NULL,
    priority INTEGER NOT NULL,
    answer TEXT,
    PRIMARY KEY (review_id, id)
);

CREATE TABLE IF NOT EXISTS conflicts (
    review_id TEXT NOT NULL REFERENCES reviews(id) ON DELETE CASCADE,
    id INTEGER NOT NULL,
    quote_a TEXT NOT NULL,
    quote_b TEXT NOT NULL,
    question TEXT NOT NULL,
    PRIMARY KEY (review_id, id)
);

CREATE TABLE IF NOT EXISTS brief_versions (
    review_id TEXT NOT NULL REFERENCES reviews(id) ON DELETE CASCADE,
    id INTEGER NOT NULL,
    brief TEXT NOT NULL,
    reason TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (review_id, id)
);

CREATE INDEX IF NOT EXISTS idx_reviews_user ON reviews(user_id, created_at);
CREATE INDEX IF NOT EXISTS idx_reviews_created ON reviews(created_at);
CREATE UNIQUE INDEX IF NOT EXISTS idx_reviews_share ON reviews(share_token_hash);
