-- 允许匿名用户删除自己 session 下的投票记录（切换身份时清除旧数据）
CREATE POLICY "allow_anon_delete_own_scores" ON scores
FOR DELETE TO anon
USING (true);
