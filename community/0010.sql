-- Retire the unused object storage schema. Do not remove any library data on
-- installations that used it. Fingerprints belong to timing proposals and stay.
CREATE TABLE check_empty_project_storage (
  nonempty INTEGER NOT NULL CONSTRAINT project_storage_must_be_empty CHECK(nonempty=0)
);
INSERT INTO check_empty_project_storage
SELECT EXISTS(SELECT 1 FROM projects)
    OR EXISTS(SELECT 1 FROM project_votes)
    OR EXISTS(SELECT 1 FROM project_reports)
    OR EXISTS(SELECT 1 FROM project_removals)
    OR EXISTS(SELECT 1 FROM discarded_objects)
    OR EXISTS(SELECT 1 FROM r2_objects)
    OR EXISTS(SELECT 1 FROM r2_budget WHERE reserved<>0);
DROP TABLE check_empty_project_storage;

DROP VIEW r2_usage;
DROP TRIGGER reserve_r2;
DROP TRIGGER release_r2;
DROP TRIGGER project_deleted;
DROP TRIGGER project_replaced;
DROP TABLE project_votes;
DROP TABLE project_reports;
DROP TABLE project_removals;
DROP TABLE projects;
DROP TABLE discarded_objects;
DROP TABLE r2_objects;
DROP TABLE r2_budget;
