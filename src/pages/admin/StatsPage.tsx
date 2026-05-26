import { useState, useEffect, useCallback, useRef } from 'react';
import AdminLayout from '@/components/layouts/AdminLayout';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { supabase } from '@/db/supabase';
import type { ScoringEvent, Project, Judge, Score } from '@/types/index';
import { EVENT_TYPE_LABEL } from '@/types/index';
import { RefreshCw, ChevronDown, ChevronUp, Clock } from 'lucide-react';

interface ProjectStatRow {
  project: Project;
  event: ScoringEvent;
  judge_votes_total: number;
  audience_actual: number;
  audience_effective: number;
  total_votes: number;
  judge_scores: Array<{ judge: Judge; votes: number; updated_at: string }>;
  audience_scores: Score[];
  rank: number;
}

type FilterType = 'team' | 'individual';

// 计算有效观众票数（绝对上限）
function calcEffectiveAudience(audienceCount: number, maxVotes: number): number {
  return Math.min(audienceCount, maxVotes);
}

export default function StatsPage() {
  const [stats, setStats] = useState<ProjectStatRow[]>([]);
  const [teamStats, setTeamStats] = useState<ProjectStatRow[]>([]);
  const [individualStats, setIndividualStats] = useState<ProjectStatRow[]>([]);
  const [allJudges, setAllJudges] = useState<Judge[]>([]);
  const [filter, setFilter] = useState<FilterType>('team');
  const [loading, setLoading] = useState(true);
  const [lastRefresh, setLastRefresh] = useState<Date>(new Date());
  const [detailProject, setDetailProject] = useState<ProjectStatRow | null>(null);
  const [expandedProject, setExpandedProject] = useState<string | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const loadStats = useCallback(async () => {
    const [eventsRes, projectsRes, judgesRes, scoresRes, settingsRes] = await Promise.all([
      supabase.from('events').select('*'),
      supabase.from('projects').select('*').order('number'),
      supabase.from('judges').select('*'),
      supabase.from('scores').select('*').order('updated_at', { ascending: false }),
      supabase.from('settings').select('*'),
    ]);

    const events: ScoringEvent[] = eventsRes.data ?? [];
    const projects: Project[] = projectsRes.data ?? [];
    const judges: Judge[] = judgesRes.data ?? [];
    const allScores: Score[] = scoresRes.data ?? [];
    const settingsMap: Record<string, string> = {};
    for (const s of settingsRes.data ?? []) settingsMap[s.key] = s.value;

    setAllJudges(judges);

    // 观众最大票数上限，默认 100
    const maxVotes = Number(settingsMap.audience_max_votes ?? 100);
    const judgeMap = new Map(judges.map((j) => [j.id, j]));
    const eventMap = new Map(events.map((e) => [e.id, e]));

    const computeStats = (filteredProjects: Project[]): ProjectStatRow[] => {
      const rows: ProjectStatRow[] = filteredProjects.map((project) => {
        const projectScores = allScores.filter((s) => s.project_id === project.id);

        // 评委：每条记录的 score 字段 = 该评委投的票数
        const judgeEntries = projectScores.filter((s) => s.scorer_type === 'judge' && s.judge_id);
        const judge_scores = judgeEntries.map((s) => ({
          judge: judgeMap.get(s.judge_id!) ?? { id: s.judge_id!, name: '未知评委', weight: 1, max_votes: 5, created_at: '' },
          votes: s.score,
          updated_at: s.updated_at,
        }));
        const judge_votes_total = judge_scores.reduce((sum, js) => sum + js.votes, 0);

        // 观众：score=1 代表投票，score=0 代表取消投票
        const audienceScores = projectScores.filter((s) => s.scorer_type === 'audience');
        const audience_actual = audienceScores.filter((s) => s.score === 1).length;
        const audience_effective = calcEffectiveAudience(audience_actual, maxVotes);
        const total_votes = judge_votes_total + audience_effective;

        const event = eventMap.get(project.event_id) ?? {
          id: project.event_id,
          name: '未知赛事',
          type: 'team' as const,
          created_at: '',
        };
        return {
          project,
          event,
          judge_votes_total,
          audience_actual,
          audience_effective,
          total_votes,
          judge_scores,
          audience_scores: audienceScores,
          rank: 0,
        };
      });

      // 排名：总票数降序，相同按编号升序
      rows.sort((a, b) => {
        if (b.total_votes !== a.total_votes) return b.total_votes - a.total_votes;
        return a.project.number.localeCompare(b.project.number, undefined, { numeric: true });
      });
      rows.forEach((r, i) => { r.rank = i + 1; });
      return rows;
    };

    const team = computeStats(projects.filter((p) => eventMap.get(p.event_id)?.type === 'team'));
    const individual = computeStats(projects.filter((p) => eventMap.get(p.event_id)?.type === 'individual'));

    setTeamStats(team);
    setIndividualStats(individual);
    setStats([]);
    setLastRefresh(new Date());
    setLoading(false);
  }, []);

  useEffect(() => {
    loadStats();
    timerRef.current = setInterval(loadStats, 10000);
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [loadStats]);

  const displayStats = filter === 'team' ? teamStats : individualStats;

  const formatTime = (d: Date) =>
    `${d.getHours().toString().padStart(2, '0')}:${d.getMinutes().toString().padStart(2, '0')}:${d.getSeconds().toString().padStart(2, '0')}`;

  if (loading) {
    return (
      <AdminLayout>
        <div className="flex items-center justify-center h-64">
          <div className="text-muted-foreground text-sm">加载中…</div>
        </div>
      </AdminLayout>
    );
  }

  return (
    <AdminLayout>
      <div className="space-y-4 max-w-5xl">
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div>
            <h1 className="text-xl font-semibold text-foreground">实时统计</h1>
            <p className="text-sm text-muted-foreground mt-1">项目排名与投票统计，每10秒自动刷新</p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span className="flex items-center gap-1 text-xs text-muted-foreground">
              <Clock className="w-3 h-3" />
              {formatTime(lastRefresh)}
            </span>
            <Button variant="outline" size="sm" className="gap-1 h-8" onClick={loadStats}>
              <RefreshCw className="w-3.5 h-3.5" />
              刷新
            </Button>
          </div>
        </div>

        {/* 筛选标签 */}
        <div className="flex gap-2">
          {(['team', 'individual'] as FilterType[]).map((f) => (
            <Button
              key={f}
              variant={filter === f ? 'default' : 'outline'}
              size="sm"
              className="h-8 text-xs"
              onClick={() => setFilter(f)}
            >
              {EVENT_TYPE_LABEL[f]}
            </Button>
          ))}
        </div>

        {/* 统计表格 */}
        {displayStats.length === 0 ? (
          <div className="bg-card border border-border rounded-sm p-8 text-center text-muted-foreground text-sm">
            暂无数据
          </div>
        ) : (
          <div className="bg-card border border-border rounded-sm shadow-card overflow-hidden">
            {/* 表头 */}
            <div className="hidden md:grid grid-cols-12 gap-2 px-4 py-2.5 border-b border-border bg-muted/30 text-xs text-muted-foreground font-medium">
              <span className="col-span-1 text-center">排名</span>
              <span className="col-span-1">编号</span>
              <span className="col-span-4">项目名称</span>
              <span className="col-span-2 text-center">评委总票</span>
              <span className="col-span-2 text-center">观众票</span>
              <span className="col-span-2 text-right">最终总票</span>
            </div>

            <div className="divide-y divide-border">
              {displayStats.map((row) => (
                <div key={row.project.id}>
                  {/* 桌面端行 */}
                  <button
                    type="button"
                    onClick={() => setDetailProject(row)}
                    className="hidden md:grid grid-cols-12 gap-2 items-center px-4 py-3 w-full text-left hover:bg-muted/20 active:bg-muted/30 transition-colors cursor-pointer"
                  >
                    <div className="col-span-1 flex justify-center">
                      <span className={`inline-flex items-center justify-center w-7 h-7 rounded-sm text-xs font-bold ${
                        row.rank === 1 ? 'bg-yellow-100 text-yellow-700'
                        : row.rank === 2 ? 'bg-gray-100 text-gray-600'
                        : row.rank === 3 ? 'bg-orange-100 text-orange-600'
                        : 'bg-muted text-muted-foreground'
                      }`}>
                        {row.rank}
                      </span>
                    </div>
                    <span className="col-span-1 text-xs font-mono text-muted-foreground truncate">{row.project.number}</span>
                    <span className="col-span-4 text-sm font-medium truncate">{row.project.name}</span>
                    <div className="col-span-2 text-center">
                      <span className="text-sm font-mono font-semibold text-foreground">{row.judge_votes_total}</span>
                      <span className="text-xs text-muted-foreground ml-1">票</span>
                    </div>
                    <div className="col-span-2 text-center">
                      <span className="text-sm font-mono font-semibold text-foreground">{row.audience_effective}</span>
                      <span className="text-xs text-muted-foreground ml-0.5">/</span>
                      <span className="text-xs text-muted-foreground ml-0.5">{row.audience_actual}</span>
                    </div>
                    <div className="col-span-2 text-right">
                      <span className="text-base font-bold font-mono text-primary">{row.total_votes}</span>
                    </div>
                  </button>

                  {/* 移动端卡片 */}
                  <div className="md:hidden px-4 py-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className={`inline-flex items-center justify-center w-7 h-7 rounded-sm text-xs font-bold shrink-0 ${
                          row.rank === 1 ? 'bg-yellow-100 text-yellow-700'
                          : row.rank === 2 ? 'bg-gray-100 text-gray-600'
                          : row.rank === 3 ? 'bg-orange-100 text-orange-600'
                          : 'bg-muted text-muted-foreground'
                        }`}>
                          {row.rank}
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-medium truncate">{row.project.name}</p>
                          <p className="text-xs text-muted-foreground">编号 {row.project.number}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-base font-bold font-mono text-primary">{row.total_votes}</span>
                        <Button
                          variant="ghost" size="icon" className="w-7 h-7"
                          onClick={() => setExpandedProject(expandedProject === row.project.id ? null : row.project.id)}
                        >
                          {expandedProject === row.project.id
                            ? <ChevronUp className="w-4 h-4" />
                            : <ChevronDown className="w-4 h-4" />
                          }
                        </Button>
                      </div>
                    </div>
                    {expandedProject === row.project.id && (
                      <div className="mt-3 space-y-1 text-xs text-muted-foreground pl-9">
                        <p>评委总票数：<span className="font-semibold text-foreground font-mono">{row.judge_votes_total}</span></p>
                        <p>观众有效/实际：<span className="font-semibold text-foreground font-mono">{row.audience_effective}/{row.audience_actual}</span></p>
                        <Button
                          variant="link" size="sm"
                          className="text-xs h-6 p-0 text-primary"
                          onClick={() => setDetailProject(row)}
                        >
                          查看投票详情
                        </Button>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 图例说明 */}
        <p className="text-xs text-muted-foreground">
          观众票列：<span className="font-semibold">有效票</span> / 实际票数；最终总票 = 评委总票 + 有效观众票
        </p>
      </div>

      {/* 投票详情对话框 */}
      <Dialog open={!!detailProject} onOpenChange={(open) => { if (!open) setDetailProject(null); }}>
        <DialogContent className="max-w-[calc(100%-2rem)] md:max-w-lg max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-base">
              {detailProject?.project.name}
              <span className="ml-2 text-sm font-normal text-muted-foreground">详细投票</span>
            </DialogTitle>
          </DialogHeader>
          {detailProject && (
            <div className="space-y-4">
              {/* 总票数汇总 */}
              <div className="bg-accent rounded-sm px-4 py-3">
                <p className="text-xs text-muted-foreground mb-2">票数汇总</p>
                <div className="grid grid-cols-3 gap-3 text-center">
                  <div>
                    <p className="text-xl font-bold font-mono text-primary">{detailProject.judge_votes_total}</p>
                    <p className="text-xs text-muted-foreground mt-0.5">评委总票</p>
                  </div>
                  <div>
                    <p className="text-xl font-bold font-mono text-foreground">{detailProject.audience_effective}</p>
                    <p className="text-xs text-muted-foreground mt-0.5">有效观众票</p>
                    {detailProject.audience_actual > detailProject.audience_effective && (
                      <p className="text-xs text-destructive">（实际 {detailProject.audience_actual}，已截帽）</p>
                    )}
                  </div>
                  <div>
                    <p className="text-2xl font-bold font-mono text-primary">{detailProject.total_votes}</p>
                    <p className="text-xs text-muted-foreground mt-0.5">最终总票</p>
                  </div>
                </div>
              </div>

              {/* 评委明细 */}
              {(() => {
                const votedIds = new Set(detailProject.judge_scores.map((js) => js.judge.id));
                const notVoted = allJudges.filter((j) => !votedIds.has(j.id));
                return (
                  <div className="space-y-3">
                    {/* 已投票评委 */}
                    <div>
                      <p className="text-sm font-semibold mb-2">
                        已投票评委
                        <span className="ml-1 text-muted-foreground font-normal text-xs">
                          ({detailProject.judge_scores.length} / {allJudges.length} 位)
                        </span>
                      </p>
                      {detailProject.judge_scores.length === 0 ? (
                        <p className="text-xs text-muted-foreground">暂无评委投票</p>
                      ) : (
                        <div className="space-y-1.5">
                          {detailProject.judge_scores.map((js, idx) => (
                            <div
                              key={idx}
                              className="flex items-center justify-between px-3 py-2 bg-background border border-border rounded-sm text-sm"
                            >
                              <span className="font-medium">{js.judge.name}</span>
                              <div className="flex items-center gap-3">
                                <span className="text-xs text-muted-foreground">
                                  {new Date(js.updated_at).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })}
                                </span>
                                <span className="font-bold font-mono text-primary text-base">{js.votes} 票</span>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* 未投票评委 */}
                    {notVoted.length > 0 && (
                      <div>
                        <p className="text-sm font-semibold mb-2 text-destructive">
                          未投票评委
                          <span className="ml-1 font-normal text-xs">({notVoted.length} 位)</span>
                        </p>
                        <div className="space-y-1.5">
                          {notVoted.map((j) => (
                            <div
                              key={j.id}
                              className="flex items-center justify-between px-3 py-2 bg-destructive/5 border border-destructive/20 rounded-sm text-sm"
                            >
                              <span className="font-medium text-foreground">{j.name}</span>
                              <span className="text-xs text-destructive font-medium">未投票</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* 观众明细 */}
              <div>
                <p className="text-sm font-semibold mb-2">
                  观众投票 ({detailProject.audience_actual} 人投票，有效 {detailProject.audience_effective} 票)
                </p>
                {detailProject.audience_actual === 0 ? (
                  <p className="text-xs text-muted-foreground">暂无观众投票</p>
                ) : (
                  <div className="text-xs text-muted-foreground bg-muted/30 rounded-sm px-3 py-2">
                    共 {detailProject.audience_scores.filter(s => s.score === 1).length} 位观众投票，
                    {detailProject.audience_scores.filter(s => s.score === 0).length} 位已取消。
                    {detailProject.audience_actual > detailProject.audience_effective &&
                      ` 观众票超出最大上限，截帽后有效 ${detailProject.audience_effective} 票。`}
                  </div>
                )}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </AdminLayout>
  );
}
