-- Existing sessions retain member access. Only a fresh GitHub login can grant admin access.
ALTER TABLE sessions ADD COLUMN github_until INTEGER NOT NULL DEFAULT 0;
CREATE INDEX member_sessions ON sessions(member_id);

CREATE TABLE admin_events (
  id INTEGER PRIMARY KEY,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()),
  actor TEXT NOT NULL,
  action TEXT NOT NULL CHECK(action IN ('block','unblock','remove','restore','invite')),
  target TEXT NOT NULL,
  reason TEXT NOT NULL CHECK(length(trim(reason)) BETWEEN 1 AND 300)
);
CREATE INDEX admin_target ON admin_events(target,action);
CREATE INDEX admin_listing ON proposals(created_at DESC,id DESC);

-- The log entry and its effects succeed or fail as a single statement.
CREATE TRIGGER apply_member_action AFTER INSERT ON admin_events
WHEN NEW.action IN ('block','unblock') BEGIN
  UPDATE members SET disabled=(NEW.action='block') WHERE id=NEW.target;
  DELETE FROM sessions WHERE member_id=NEW.target;
END;
CREATE TRIGGER apply_proposal_action AFTER INSERT ON admin_events
WHEN NEW.action IN ('remove','restore') BEGIN
  UPDATE proposals SET status=CASE NEW.action WHEN 'remove' THEN 'hidden' ELSE 'published' END
    WHERE id=NEW.target;
END;
CREATE TRIGGER immutable_admin_update BEFORE UPDATE ON admin_events BEGIN
  SELECT RAISE(ABORT,'Admin events are append-only');
END;
CREATE TRIGGER immutable_admin_delete BEFORE DELETE ON admin_events BEGIN
  SELECT RAISE(ABORT,'Admin events are append-only');
END;
