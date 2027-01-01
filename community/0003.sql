-- Existing key-based members remain usable. OAuth identity is scoped to its issuer.
ALTER TABLE members ADD COLUMN subject_hash TEXT;
CREATE UNIQUE INDEX member_subject ON members(subject_hash);

CREATE TABLE login_attempts (
  state_hash TEXT PRIMARY KEY NOT NULL,
  provider TEXT NOT NULL CHECK(provider IN ('github','google')),
  origin TEXT NOT NULL,
  challenge TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX login_expiry ON login_attempts(expires_at);

CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY NOT NULL,
  member_id TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
);
CREATE INDEX session_expiry ON sessions(expires_at);
CREATE INDEX member_contributions ON proposals(author_id,created_at DESC,id DESC);
