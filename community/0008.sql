-- Timing-only contributions remain independent of stored projects.
CREATE TABLE proposal_fingerprints (
  proposal_id TEXT PRIMARY KEY REFERENCES proposals(id) ON DELETE CASCADE,
  content_id TEXT NOT NULL, grid_id TEXT NOT NULL, track INTEGER NOT NULL
);
CREATE TABLE projects (
  id TEXT PRIMARY KEY, owner TEXT NOT NULL REFERENCES members(id),
  object_key TEXT UNIQUE NOT NULL, digest TEXT NOT NULL, bytes INTEGER NOT NULL,
  title TEXT NOT NULL, artist TEXT NOT NULL, score TEXT NOT NULL, recording TEXT NOT NULL,
  track INTEGER NOT NULL, updated INTEGER NOT NULL, markers INTEGER NOT NULL,
  public INTEGER NOT NULL CHECK(public IN (0,1)),
  family TEXT, edition TEXT, revision INTEGER NOT NULL, previous TEXT,
  label TEXT, license TEXT, credit TEXT, url TEXT, searchable TEXT
);
CREATE UNIQUE INDEX private_source ON projects(owner,score,recording) WHERE public=0;
CREATE UNIQUE INDEX edition_revision ON projects(edition,revision);
CREATE INDEX project_owner ON projects(owner,updated);
CREATE INDEX public_family ON projects(public,family);
CREATE TABLE project_votes (
  project TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  voter TEXT NOT NULL REFERENCES members(id), rating INTEGER NOT NULL CHECK(rating IN (-1,1)),
  PRIMARY KEY(project,voter)
);
CREATE TABLE project_reports (
  project TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  reporter TEXT NOT NULL REFERENCES members(id), reason TEXT NOT NULL, created INTEGER NOT NULL,
  PRIMARY KEY(project,reporter)
);
CREATE TABLE project_removals (
  project TEXT PRIMARY KEY, moderator TEXT NOT NULL, reason TEXT NOT NULL, created INTEGER NOT NULL
);
-- Delete queued objects after committing the change to visibility in D1.
CREATE TABLE discarded_objects (key TEXT PRIMARY KEY);
CREATE TRIGGER project_deleted AFTER DELETE ON projects BEGIN
  INSERT INTO discarded_objects VALUES(OLD.object_key);
END;
CREATE TRIGGER project_replaced AFTER UPDATE OF object_key ON projects BEGIN
  INSERT INTO discarded_objects VALUES(OLD.object_key);
END;
