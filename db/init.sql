-- PostgreSQL schema for Primary Sing (Church Primary Music Slideshow)

CREATE TABLE IF NOT EXISTS pictures (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  byte_size INTEGER NOT NULL,
  image_data BYTEA NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS songs (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  subtitle TEXT NOT NULL DEFAULT '',
  lyrics TEXT NOT NULL,
  chorus TEXT NOT NULL DEFAULT '',
  image_position TEXT NOT NULL DEFAULT 'right' CHECK (image_position IN ('left', 'right', 'alternate')),
  picture_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  words_per_slide INTEGER NOT NULL DEFAULT 22 CHECK (words_per_slide BETWEEN 8 AND 60),
  archived BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS app_meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_songs_archived_updated ON songs (archived, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_pictures_created ON pictures (created_at DESC);
