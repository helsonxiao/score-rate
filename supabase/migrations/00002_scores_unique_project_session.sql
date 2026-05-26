ALTER TABLE scores ADD CONSTRAINT scores_project_session_unique UNIQUE (project_id, session_id);
