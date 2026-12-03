-- Points linked to an unresolved conflict (2026-12-03). Run once on databases created before this column.
ALTER TABLE points ADD COLUMN conflict_id INTEGER;
