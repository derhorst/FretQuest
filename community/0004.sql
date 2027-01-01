ALTER TABLE proposals ADD COLUMN quality REAL NOT NULL DEFAULT 0;
ALTER TABLE proposals ADD COLUMN tab_url TEXT CHECK(length(tab_url)<=1024);
CREATE INDEX tab_sources ON proposals(recording_id,status) WHERE tab_url IS NOT NULL;
ALTER TABLE proposals ADD COLUMN timing_id TEXT;
ALTER TABLE proposals ADD COLUMN up INTEGER NOT NULL DEFAULT 0;
ALTER TABLE proposals ADD COLUMN down INTEGER NOT NULL DEFAULT 0;
CREATE INDEX proposal_revision ON proposals(previous_id);
CREATE UNIQUE INDEX unique_timing ON proposals(author_id,score_id,recording_id,timing_id)
  WHERE status<>'revoked' OR up+down>0;
UPDATE proposals SET up=(SELECT count(*) FROM votes WHERE proposal_id=proposals.id AND rating=1),
  down=(SELECT count(*) FROM votes WHERE proposal_id=proposals.id AND rating=-1);

-- Keep counts in the vote transaction, including changes to an existing vote.
CREATE TRIGGER count_vote AFTER INSERT ON votes BEGIN
  UPDATE proposals SET up=up+(NEW.rating=1),down=down+(NEW.rating=-1) WHERE id=NEW.proposal_id;
END;
CREATE TRIGGER change_vote AFTER UPDATE OF rating ON votes BEGIN
  UPDATE proposals SET up=up+(NEW.rating=1)-(OLD.rating=1),
    down=down+(NEW.rating=-1)-(OLD.rating=-1) WHERE id=NEW.proposal_id;
END;
CREATE TRIGGER remove_vote AFTER DELETE ON votes BEGIN
  UPDATE proposals SET up=up-(OLD.rating=1),down=down-(OLD.rating=-1) WHERE id=OLD.proposal_id;
END;

-- Two prior votes on each side keep a single vote from dominating the ranking.
CREATE VIEW community_scores AS
  SELECT p.*,
    (up+2.0)/(up+down+4.0) AS trust,
    EXISTS(SELECT 1 FROM proposals newer WHERE newer.previous_id=p.id) AS superseded,
    CASE
      WHEN down>=3 AND down>=2*up THEN 'low'
      WHEN up>=3 AND up>=2*down THEN 'trusted'
      WHEN up+down=0 THEN 'new'
      ELSE 'rated'
    END AS standing
  FROM proposals p;

CREATE VIEW community_visible AS
  SELECT s.* FROM community_scores s JOIN members m ON m.id=s.author_id
  WHERE s.status='published' AND s.standing<>'low' AND s.superseded=0 AND m.disabled=0;
