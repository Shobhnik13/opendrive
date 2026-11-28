-- Idempotent: safe to run against an existing database.

DO $$ BEGIN
  CREATE TYPE visibility AS ENUM ('private', 'public');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE upload_status AS ENUM ('pending', 'ready');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS users (
  id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  email TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  token_version INTEGER NOT NULL DEFAULT 0,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NULL,
  deleted_at TIMESTAMPTZ NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_users_id ON users(id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email ON users(LOWER(email));

CREATE TABLE IF NOT EXISTS files (
  id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id INTEGER NULL,
  share_id TEXT NOT NULL,
  object_key TEXT NOT NULL,
  upload_id TEXT NULL,
  name TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  size_bytes BIGINT NOT NULL,
  visibility visibility NOT NULL DEFAULT 'private',
  status upload_status NOT NULL DEFAULT 'pending',
  view_count INTEGER NOT NULL DEFAULT 0,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NULL,
  deleted_at TIMESTAMPTZ NULL
);

ALTER TABLE files ADD COLUMN IF NOT EXISTS user_id INTEGER NULL;

DO $$ BEGIN
  ALTER TABLE files ADD CONSTRAINT fk_files_user_id FOREIGN KEY(user_id) REFERENCES users(id);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS idx_files_id ON files(id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_files_share_id ON files(share_id);
CREATE INDEX IF NOT EXISTS idx_files_user_id ON files(user_id);
CREATE INDEX IF NOT EXISTS idx_files_active_status ON files(active, status);

DO $$ BEGIN
  CREATE TYPE file_event AS ENUM ('view', 'download');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS file_events (
  id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  file_id INTEGER NOT NULL,
  event file_event NOT NULL,
  visitor_hash TEXT NOT NULL,
  source TEXT NOT NULL,
  referrer_host TEXT NULL,
  device TEXT NOT NULL,
  browser TEXT NOT NULL,
  os TEXT NOT NULL,
  country TEXT NULL,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NULL,
  deleted_at TIMESTAMPTZ NULL,

  CONSTRAINT fk_file_events_file_id FOREIGN KEY(file_id) REFERENCES files(id)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_file_events_id ON file_events(id);
CREATE INDEX IF NOT EXISTS idx_file_events_file_id_created_at ON file_events(file_id, created_at);
