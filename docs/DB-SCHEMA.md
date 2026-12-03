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

CREATE INDEX IF NOT EXISTS idx_reviews_user ON reviews(user_id, created_at);
CREATE INDEX IF NOT EXISTS idx_reviews_created ON reviews(created_at);
```
The composite primary keys already index `review_id`.

## Rules
- `reviews.id`: 16 random bytes from `crypto.getRandomValues`, base64url encoded.
- D1 enforces foreign keys by default, so deleting a review cascades.
- `questions.point_id` refers to `points.id` in the same review. Code checks it exists. There is no FK because points are only deleted with their review.
- Use `env.DB.prepare(sql).bind(...)` for every query. Never build SQL from strings.
- `points.conflict_id` is the unresolved conflict that locks the point, or NULL. Resolving deletes the conflict and clears it. Older databases: run `backend/migrations/0001_points_conflict_id.sql` once.
- A manual edit sets source `user_edit`. It is shown as "edited by you".
- Every review query filters by `user_id` and hides rows older than 7 days.
- The daily cron deletes reviews older than 7 days: `DELETE FROM reviews WHERE created_at < datetime('now', '-7 days')`.
- Apply the schema with `wrangler d1 execute briefready --file=backend/schema.sql`, with `--local` for development and `--remote` for production.
