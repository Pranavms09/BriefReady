# BriefReady: Database Schema (Cloudflare D1)

## Relations
Each review belongs to one Firebase user (`user_id` = uid). One review has many points, questions and conflicts. A question may link to one point in the same review.

Child rows use a composite key `(review_id, id)`, with `id` numbered 1..n per review. This lets the whole review be saved in one `env.DB.batch([...])` without reading back generated IDs. D1 has no interactive transactions, and a batch is atomic.

## backend/schema.sql
```sql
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
```
The composite primary keys already index `review_id`.

## Rules
- `reviews.id`: 16 random bytes from `crypto.getRandomValues`, base64url encoded.
- D1 enforces foreign keys by default, so deleting a review cascades.
- `questions.point_id` refers to `points.id` in the same review. Code checks it exists. There is no FK because points are only deleted with their review.
- Use `env.DB.prepare(sql).bind(...)` for every query. Never build SQL from strings.
- `points.conflict_id` is the unresolved conflict that locks the point, or NULL. Resolving deletes the conflict and clears it.
- `reviews.share_token_hash`: SHA-256 hex of the client link token, never the token. `share_expires_at` is 7 days after the link was made. Both NULL when off.
- `reviews.new_answers`: client answers since the owner last opened the review.
- `points.change`: New, Changed, Unchanged or Removed by client after a revised request; NULL otherwise. `old_quote` holds the earlier quote of a Changed point. Removed points are left out of the brief and counts.
- `brief_versions`: every brief text with a reason; the last 20 per review are kept.
- `reviews.language`, `script`: detected by code. `brief_lang`: `en`, `hi` or `mr`. `points.summary`: English summary from the AI, cleared on edit or answer.
- Older databases: run each `backend/migrations/` file not yet applied, in order (0001 to 0004).
- A manual edit sets source `user_edit`. It is shown as "edited by you".
- Every review query filters by `user_id` and hides rows older than 7 days.
- The daily cron deletes reviews older than 7 days: `DELETE FROM reviews WHERE created_at < datetime('now', '-7 days')`.
- Apply the schema with `wrangler d1 execute briefready --file=backend/schema.sql`, with `--local` for development and `--remote` for production.
