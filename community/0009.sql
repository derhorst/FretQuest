-- One budget across accounts and Worker instances. Daily request caps are
-- deliberately independent of the start date of the account billing cycle.
CREATE TABLE r2_budget (
  id INTEGER PRIMARY KEY CHECK(id=1),
  max_bytes INTEGER NOT NULL DEFAULT 7500000000 CHECK(max_bytes BETWEEN 0 AND 7500000000),
  max_puts INTEGER NOT NULL DEFAULT 1000 CHECK(max_puts BETWEEN 0 AND 1000),
  max_gets INTEGER NOT NULL DEFAULT 20000 CHECK(max_gets BETWEEN 0 AND 20000),
  reserved INTEGER NOT NULL DEFAULT 0 CHECK(reserved>=0),
  put_day INTEGER NOT NULL DEFAULT 0,
  puts INTEGER NOT NULL DEFAULT 0 CHECK(puts>=0),
  get_day INTEGER NOT NULL DEFAULT 0,
  gets INTEGER NOT NULL DEFAULT 0 CHECK(gets>=0)
);
CREATE TABLE r2_objects (
  key TEXT PRIMARY KEY NOT NULL,
  bytes INTEGER NOT NULL CHECK(bytes>0)
);
INSERT INTO r2_objects SELECT object_key,bytes FROM projects;
-- Pre-migration queue rows do not have a known size. Charge the upper bound.
INSERT INTO r2_objects SELECT key,25165824 FROM discarded_objects;
INSERT INTO r2_budget(id,reserved) SELECT 1,coalesce(sum(bytes),0) FROM r2_objects;
CREATE VIEW r2_usage AS
  SELECT max_bytes,max_puts,max_gets,reserved,
    CASE WHEN put_day=unixepoch()/86400 THEN puts ELSE 0 END AS puts,
    CASE WHEN get_day=unixepoch()/86400 THEN gets ELSE 0 END AS gets
  FROM r2_budget WHERE id=1;

-- An upload reserves its full size before PUT, even during replacement.
-- Keep it charged through application errors and deferred object deletion.
CREATE TRIGGER reserve_r2 AFTER INSERT ON r2_objects BEGIN
  UPDATE r2_budget SET reserved=reserved+NEW.bytes,put_day=unixepoch()/86400,
    puts=CASE WHEN put_day=unixepoch()/86400 THEN puts+1 ELSE 1 END WHERE id=1;
END;
CREATE TRIGGER release_r2 AFTER DELETE ON discarded_objects BEGIN
  UPDATE r2_budget SET reserved=reserved-coalesce((SELECT bytes FROM r2_objects WHERE key=OLD.key),0)
    WHERE id=1;
  DELETE FROM r2_objects WHERE key=OLD.key;
END;
