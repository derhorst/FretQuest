-- Individually revocable, random member credentials. Store only SHA-256 digests.
CREATE TABLE members (
  id TEXT PRIMARY KEY NOT NULL,
  token_hash TEXT NOT NULL UNIQUE CHECK(length(token_hash)=64),
  disabled INTEGER NOT NULL DEFAULT 0 CHECK(disabled IN (0,1))
);
CREATE INDEX moderation_queue ON proposals(status,created_at);
CREATE INDEX author_revisions ON proposals(score_id,recording_id,author_id,created_at DESC);
