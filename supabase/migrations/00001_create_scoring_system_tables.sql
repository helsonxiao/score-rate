
-- 赛事表
CREATE TABLE events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  type text NOT NULL CHECK (type IN ('team', 'individual')),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 项目表
CREATE TABLE projects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id uuid NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  name text NOT NULL,
  number text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 评委表
CREATE TABLE judges (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  weight numeric NOT NULL DEFAULT 1 CHECK (weight > 0),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 评分表
CREATE TABLE scores (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  scorer_type text NOT NULL CHECK (scorer_type IN ('judge', 'audience')),
  judge_id uuid REFERENCES judges(id) ON DELETE SET NULL,
  session_id text NOT NULL,
  score numeric NOT NULL CHECK (score >= 0 AND score <= 100),
  submitted_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(project_id, session_id)
);

-- 系统设置表
CREATE TABLE settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  key text NOT NULL UNIQUE,
  value text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 插入默认设置
INSERT INTO settings (key, value) VALUES
  ('judge_password', 'judge2024'),
  ('audience_weight', '1');

-- 开启Realtime
ALTER PUBLICATION supabase_realtime ADD TABLE scores;
ALTER PUBLICATION supabase_realtime ADD TABLE judges;
ALTER PUBLICATION supabase_realtime ADD TABLE settings;

-- RLS策略（无需登录，全部公开）
ALTER TABLE events ENABLE ROW LEVEL SECURITY;
ALTER TABLE projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE judges ENABLE ROW LEVEL SECURITY;
ALTER TABLE scores ENABLE ROW LEVEL SECURITY;
ALTER TABLE settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "allow_all_events" ON events FOR ALL TO anon USING (true) WITH CHECK (true);
CREATE POLICY "allow_all_projects" ON projects FOR ALL TO anon USING (true) WITH CHECK (true);
CREATE POLICY "allow_all_judges" ON judges FOR ALL TO anon USING (true) WITH CHECK (true);
CREATE POLICY "allow_all_scores" ON scores FOR ALL TO anon USING (true) WITH CHECK (true);
CREATE POLICY "allow_all_settings" ON settings FOR ALL TO anon USING (true) WITH CHECK (true);
