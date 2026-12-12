-- Hindi, Marathi and Hinglish requests (2026-12-12). Run once on databases created before these columns.
ALTER TABLE reviews ADD COLUMN language TEXT NOT NULL DEFAULT 'en';
ALTER TABLE reviews ADD COLUMN script TEXT NOT NULL DEFAULT 'Latin';
ALTER TABLE reviews ADD COLUMN brief_lang TEXT NOT NULL DEFAULT 'en';
ALTER TABLE points ADD COLUMN summary TEXT;
