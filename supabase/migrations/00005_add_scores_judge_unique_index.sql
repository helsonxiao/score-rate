CREATE UNIQUE INDEX scores_project_judge_unique ON public.scores (project_id, judge_id)
  WHERE scorer_type = 'judge' AND judge_id IS NOT NULL;
