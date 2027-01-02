-- Opt-in score publication is independent of marker votes and revisions.
-- One owner per exact file. A new publication gets a new (revocable) ID.
CREATE TABLE shared_scores (
  id TEXT PRIMARY KEY NOT NULL,
  score_id TEXT NOT NULL UNIQUE CHECK(length(score_id)=64),
  owner TEXT NOT NULL REFERENCES members(id),
  created_at INTEGER NOT NULL DEFAULT (unixepoch()),
  hidden INTEGER NOT NULL DEFAULT 0 CHECK(hidden IN (0,1)),
  searchable TEXT NOT NULL,
  metadata TEXT NOT NULL CHECK(json_valid(metadata)),
  bytes INTEGER NOT NULL CHECK(bytes BETWEEN 1 AND 262144)
);
CREATE INDEX scores_by_owner ON shared_scores(owner,created_at DESC);
CREATE TABLE score_files (
  publication TEXT PRIMARY KEY REFERENCES shared_scores(id) ON DELETE CASCADE,
  data BLOB NOT NULL CHECK(typeof(data)='blob' AND length(data) BETWEEN 1 AND 262144)
);
CREATE VIEW public_scores AS
  SELECT s.* FROM shared_scores s JOIN members m ON m.id=s.owner
  WHERE s.hidden=0 AND m.disabled=0;

-- Enforce the global budget inside the write transaction, without scanning
-- score files on every upload. Hidden files still take up space.
CREATE TABLE score_usage (
  singleton INTEGER PRIMARY KEY CHECK(singleton=1),
  bytes INTEGER NOT NULL CHECK(bytes BETWEEN 0 AND 104857600),
  files INTEGER NOT NULL CHECK(files BETWEEN 0 AND 10000)
);
INSERT INTO score_usage VALUES (1,0,0);
CREATE TRIGGER reserve_score AFTER INSERT ON shared_scores BEGIN
  UPDATE score_usage SET bytes=bytes+NEW.bytes,files=files+1;
END;
CREATE TRIGGER release_score AFTER DELETE ON shared_scores BEGIN
  UPDATE score_usage SET bytes=bytes-OLD.bytes,files=files-1;
END;
CREATE TRIGGER moderate_score AFTER INSERT ON admin_events
WHEN NEW.action IN ('remove','restore') BEGIN
  UPDATE shared_scores SET hidden=(NEW.action='remove') WHERE id=NEW.target;
END;
