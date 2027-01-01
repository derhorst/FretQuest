-- Optional future D1 service. Only reviewed synchronization proposals are discoverable.
-- No scores, recording bytes, file names or practice history.
PRAGMA foreign_keys = ON;
CREATE TABLE works (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  artist TEXT NOT NULL
);
CREATE TABLE arrangements (
  score_id TEXT PRIMARY KEY CHECK(length(score_id)=64),
  work_id TEXT REFERENCES works(id),
  parent_score_id TEXT REFERENCES arrangements(score_id)
);
CREATE INDEX arrangements_by_work ON arrangements(work_id);
CREATE TABLE recordings (
  id TEXT PRIMARY KEY,
  work_id TEXT REFERENCES works(id)
);
CREATE INDEX recordings_by_work ON recordings(work_id);
CREATE TABLE proposals (
  id TEXT PRIMARY KEY,
  score_id TEXT NOT NULL REFERENCES arrangements(score_id),
  recording_id TEXT NOT NULL REFERENCES recordings(id),
  author_id TEXT NOT NULL,
  previous_id TEXT REFERENCES proposals(id),
  version INTEGER NOT NULL CHECK(version=1),
  duration REAL NOT NULL CHECK(duration>0 AND duration<=86400),
  anchors TEXT NOT NULL CHECK(length(anchors)<=1000000 AND json_valid(anchors) AND json_array_length(anchors)>=2),
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','published','hidden','revoked')),
  created_at INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX exact_match ON proposals(score_id,recording_id,status,created_at DESC);
CREATE TABLE votes (
  proposal_id TEXT NOT NULL REFERENCES proposals(id) ON DELETE CASCADE,
  voter_id TEXT NOT NULL,
  rating INTEGER NOT NULL CHECK(rating IN (-1,1)),
  PRIMARY KEY(proposal_id,voter_id)
);
CREATE TABLE reports (
  proposal_id TEXT NOT NULL REFERENCES proposals(id) ON DELETE CASCADE,
  reporter_id TEXT NOT NULL,
  reason TEXT NOT NULL,
  PRIMARY KEY(proposal_id,reporter_id)
);
