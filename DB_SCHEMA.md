# BriefReady: Database Schema (SQLite)

## Relations
One review has many points, questions and conflicts. A question may link to one point.

## schema.sql
```sql
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS reviews (
    id TEXT PRIMARY KEY,
    request_text TEXT NOT NULL,
    brief TEXT NOT NULL DEFAULT '',
    brief_edited INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS points (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    review_id TEXT NOT NULL REFERENCES reviews(id) ON DELETE CASCADE,
    category TEXT NOT NULL CHECK (category IN
        ('goal','deliverable','feature','constraint','date','responsibility')),
    field TEXT NOT NULL,
    value TEXT NOT NULL,
    label TEXT NOT NULL CHECK (label IN
        ('Confirmed','Unclear','Missing','Needs review')),
    quote TEXT,
    source TEXT NOT NULL DEFAULT 'request' CHECK (source IN
        ('request','client_reply','user_edit'))
);

CREATE TABLE IF NOT EXISTS questions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    review_id TEXT NOT NULL REFERENCES reviews(id) ON DELETE CASCADE,
    point_id INTEGER REFERENCES points(id) ON DELETE SET NULL,
    text TEXT NOT NULL,
    priority INTEGER NOT NULL,
    answer TEXT
);

CREATE TABLE IF NOT EXISTS conflicts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    review_id TEXT NOT NULL REFERENCES reviews(id) ON DELETE CASCADE,
    quote_a TEXT NOT NULL,
    quote_b TEXT NOT NULL,
    question TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_points_review ON points(review_id);
CREATE INDEX IF NOT EXISTS idx_questions_review ON questions(review_id);
CREATE INDEX IF NOT EXISTS idx_conflicts_review ON conflicts(review_id);
```

## Rules
- `reviews.id` comes from `secrets.token_urlsafe(16)`.
- Run `PRAGMA foreign_keys = ON` on every connection.
- Use `?` placeholders in all queries.
- A manual edit sets source `user_edit`. It is shown as "edited by you".
- Delete reviews older than 7 days when the app starts.
- Some free hosts erase local files on restart. Check this before deploying.
