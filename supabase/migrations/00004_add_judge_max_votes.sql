ALTER TABLE judges ADD COLUMN max_votes integer NOT NULL DEFAULT 5;
UPDATE judges SET max_votes = 5 WHERE max_votes IS NULL;
