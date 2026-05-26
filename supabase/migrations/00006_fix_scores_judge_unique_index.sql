DROP INDEX IF EXISTS scores_project_judge_unique;
CREATE UNIQUE INDEX scores_project_judge_unique ON public.scores (project_id, judge_id)
  WHERE judge_id IS NOT NULL;
