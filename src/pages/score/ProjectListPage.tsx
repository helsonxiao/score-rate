import { useState, useEffect, useCallback } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import ScoreLayout from '@/components/layouts/ScoreLayout';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import { supabase } from '@/db/supabase';
import { toast } from 'sonner';
import type { ScoringEvent, Project, Score, ScorerIdentity } from '@/types/index';
import { EVENT_TYPE_LABEL } from '@/types/index';
import {
  CheckCircle2, Circle, ChevronRight, ThumbsUp,
} from 'lucide-react';

function getScorerIdentity(): ScorerIdentity | null {
  try {
    const raw = localStorage.getItem('scorer_identity');
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
}

function getSessionId(): string | null {
  return localStorage.getItem('score_session_id');
}

interface ProjectWithScore extends Project {
  event?: ScoringEvent;
  myVotes?: number;        // 评委票数（0-10）
  audienceVoted?: boolean; // 观众是否已投票
  scored: boolean;
}

// 评委票数下拉选项将在运行时根据 max_votes 动态生成（最少 1 票，不含 0）
function buildJudgeVoteOptions(maxVotes: number) {
  return Array.from({ length: maxVotes }, (_, i) => i + 1); // 1~maxVotes
}

export default function ProjectListPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [items, setItems] = useState<ProjectWithScore[]>([]);
  const [identity, setIdentity] = useState<ScorerIdentity | null>(null);
  const [judgeMaxVotes, setJudgeMaxVotes] = useState<number>(5); // 当前评委的票数上限
  const [loading, setLoading] = useState(true);
  // URL 参数 tab=team|individual 持久化分类，返回时自动恢复
  const tabParam = searchParams.get('tab') as 'team' | 'individual' | null;
  const [filterType, setFilterType] = useState<'team' | 'individual'>(tabParam === 'individual' ? 'individual' : 'team');
  const [scoringClosed, setScoringClosed] = useState(false);
  const [submittingIds, setSubmittingIds] = useState<Set<string>>(new Set());

  const sessionId = getSessionId();

  // 切换分类时同步写入 URL
  const switchTab = (tab: 'team' | 'individual') => {
    setFilterType(tab);
    setSearchParams({ tab }, { replace: true });
  };

  const loadData = useCallback(async () => {
    const currentIdentity = getScorerIdentity();
    setIdentity(currentIdentity);

    const [eventsRes, projectsRes, statusRes] = await Promise.all([
      supabase.from('events').select('*'),
      supabase.from('projects').select('*').order('number'),
      supabase.from('settings').select('value').eq('key', 'scoring_status').maybeSingle(),
    ]);

    setScoringClosed(statusRes.data?.value === 'closed');

    const events: ScoringEvent[] = eventsRes.data ?? [];
    // 客户端进行数字排序，防止 "10" 排在 "2" 前面
    const projects: Project[] = (projectsRes.data ?? []).sort((a, b) => {
      const numA = parseInt(a.number) || 0;
      const numB = parseInt(b.number) || 0;
      return numA - numB;
    });
    const eventMap = new Map(events.map((e) => [e.id, e]));

    // 若当前身份是评委，加载该评委的 max_votes
    if (currentIdentity?.type === 'judge' && currentIdentity.judgeId) {
      const { data: judgeData } = await supabase
        .from('judges')
        .select('max_votes')
        .eq('id', currentIdentity.judgeId)
        .maybeSingle();
      setJudgeMaxVotes(judgeData?.max_votes ?? 5);
    }

    let scores: Score[] = [];
    if (sessionId) {
      const scorerType = currentIdentity?.type === 'judge' ? 'judge' : 'audience';
      if (scorerType === 'judge' && currentIdentity?.judgeId) {
        // 评委：按 judge_id 加载，实现跨设备同步
        const { data } = await supabase
          .from('scores')
          .select('*')
          .eq('judge_id', currentIdentity.judgeId)
          .eq('scorer_type', 'judge');
        scores = data ?? [];
      } else {
        // 观众：按 session_id 加载，绑定设备
        const { data } = await supabase
          .from('scores')
          .select('*')
          .eq('session_id', sessionId)
          .eq('scorer_type', 'audience');
        scores = data ?? [];
      }
    }
    const scoreMap = new Map(scores.map((s) => [s.project_id, s]));

    const enriched: ProjectWithScore[] = projects.map((p) => {
      const scoreRecord = scoreMap.get(p.id);
      const isAudience = currentIdentity?.type === 'audience';
      const myVotes = !isAudience ? scoreRecord?.score : undefined;
      return {
        ...p,
        event: eventMap.get(p.event_id),
        myVotes,
        audienceVoted: isAudience ? (scoreRecord?.score === 1) : undefined,
        // 评委：已投且票数 >= 1 才算完成；观众：已投 score=1
        scored: isAudience
          ? (scoreMap.has(p.id) && scoreRecord?.score === 1)
          : (myVotes !== undefined && myVotes >= 1),
      };
    });

    setItems(enriched);
    setLoading(false);
  }, [sessionId]);

  useEffect(() => { loadData(); }, [loadData]);

  // 观众：点击切换投票状态
  const handleAudienceToggle = async (project: ProjectWithScore) => {
    if (!sessionId || scoringClosed || submittingIds.has(project.id)) return;
    const newVote = !project.audienceVoted;
    // 乐观更新
    setItems((prev) => prev.map((p) =>
      p.id === project.id
        ? { ...p, audienceVoted: newVote, scored: newVote }
        : p
    ));
    setSubmittingIds((s) => new Set(s).add(project.id));
    try {
      const { error } = await supabase.from('scores').upsert(
        {
          project_id: project.id,
          scorer_type: 'audience',
          judge_id: null,
          session_id: sessionId,
          score: newVote ? 1 : 0,
          submitted_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'project_id,session_id' },
      );
      if (error) {
        // 回滚
        setItems((prev) => prev.map((p) =>
          p.id === project.id
            ? { ...p, audienceVoted: !newVote, scored: !newVote }
            : p
        ));
        toast.error('操作失败，请重试');
      }
    } finally {
      setSubmittingIds((s) => { const ns = new Set(s); ns.delete(project.id); return ns; });
    }
  };

  // 评委：选择票数后立即提交（按 judge_id upsert，跨设备同步）
  // session_id 固定为 judge_{judgeId}，与设备 session 完全隔离，
  // 避免与同设备的观众记录在 (project_id, session_id) 唯一索引上产生冲突
  const handleJudgeVote = async (project: ProjectWithScore, votes: number) => {
    if (!identity || identity.type !== 'judge' || scoringClosed) return;
    const prevVotes = project.myVotes;
    // 乐观更新
    setItems((prev) => prev.map((p) =>
      p.id === project.id
        ? { ...p, myVotes: votes, scored: votes >= 1 }
        : p
    ));
    setSubmittingIds((s) => new Set(s).add(project.id));
    try {
      const { error } = await supabase.from('scores').upsert(
        {
          project_id: project.id,
          scorer_type: 'judge',
          judge_id: identity.judgeId ?? null,
          session_id: `judge_${identity.judgeId}`, // 固定值，与设备 session 无关
          score: votes,
          submitted_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'project_id,judge_id' },
      );
      if (error) {
        setItems((prev) => prev.map((p) =>
          p.id === project.id
            ? { ...p, myVotes: prevVotes, scored: prevVotes !== undefined && prevVotes >= 1 }
            : p
        ));
        toast.error('提交失败，请重试');
      } else {
        toast.success(`《${project.name}》已投 ${votes} 票`);
      }
    } finally {
      setSubmittingIds((s) => { const ns = new Set(s); ns.delete(project.id); return ns; });
    }
  };

  const filtered = items.filter((p) => p.event?.type === filterType);

  // 数据加载后，若 URL 无 tab 参数则自动选中有数据的第一个分类
  useEffect(() => {
    if (items.length === 0 || tabParam) return;
    const hasTeam = items.some((p) => p.event?.type === 'team');
    switchTab(hasTeam ? 'team' : 'individual');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items]);

  // 当前分类进度
  const filteredScoredCount = filtered.filter((p) => p.scored).length;
  const filteredProgress = filtered.length > 0 ? (filteredScoredCount / filtered.length) * 100 : 0;

  // 全局总进度（团队+个人合并）
  const totalScoredCount = items.filter((p) => p.scored).length;
  const totalProgress = items.length > 0 ? (totalScoredCount / items.length) * 100 : 0;
  const isJudge = identity?.type === 'judge';
  const isAudience = identity?.type === 'audience';

  if (loading) {
    return (
      <ScoreLayout>
        <div className="flex items-center justify-center flex-1 p-6">
          <div className="text-muted-foreground text-sm">加载中…</div>
        </div>
      </ScoreLayout>
    );
  }

  return (
    <ScoreLayout>
      <div className="flex flex-col flex-1 p-4 gap-4 max-w-md mx-auto w-full">
        <div>
          <h1 className="text-base font-semibold text-foreground">项目投票列表</h1>
          {identity && (
            <p className="text-xs text-muted-foreground mt-0.5">
              当前身份：
              <span className="font-medium text-foreground">
                {isJudge ? `评委 · ${identity.judgeName}` : '观众'}
              </span>
              {isJudge && (
                <span className="ml-1 text-muted-foreground">· 选择票数后即时提交，多设备同步</span>
              )}
            </p>
          )}
          {!identity && (
            <p className="text-xs text-muted-foreground mt-0.5">请扫描二维码后选择身份开始投票</p>
          )}
        </div>

        {/* 全局总进度 */}
        {!!identity && items.length > 0 && (
          <div className="bg-card border border-border rounded-sm p-3 shadow-card space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="text-muted-foreground">全部投票进度（团队赛 + 个人赛）</span>
              <span className="font-medium text-foreground">{totalScoredCount} / {items.length}</span>
            </div>
            <Progress value={totalProgress} className="h-1.5 bg-muted" />
          </div>
        )}

        {/* 分类筛选：团队赛 / 个人赛 */}
        <div className="flex gap-2">
          {(['team', 'individual'] as const).map((f) => (
            <Button
              key={f}
              variant={filterType === f ? 'default' : 'outline'}
              size="sm"
              className="h-7 text-xs"
              onClick={() => switchTab(f)}
            >
              {EVENT_TYPE_LABEL[f]}
              {/* 当前分类小进度角标 */}
              {(() => {
                const cnt = items.filter((p) => p.event?.type === f);
                const done = cnt.filter((p) => p.scored).length;
                return cnt.length > 0 ? (
                  <span className={`ml-1.5 text-xs font-normal ${filterType === f ? 'text-primary-foreground/70' : 'text-muted-foreground'}`}>
                    {done}/{cnt.length}
                  </span>
                ) : null;
              })()}
            </Button>
          ))}
        </div>

        {/* 项目列表 */}
        {filtered.length === 0 ? (
          <div className="flex-1 flex items-center justify-center">
            <p className="text-sm text-muted-foreground">暂无项目</p>
          </div>
        ) : (
          <div className="space-y-2 pb-4">
            {filtered.map((project) => {
              const busy = submittingIds.has(project.id);
              return (
                <div
                  key={project.id}
                  className="w-full flex flex-col bg-card border border-border rounded-sm shadow-card overflow-hidden"
                >
                  {/* 第一行：状态图标 + 项目信息（点击进详情） */}
                  <button
                    type="button"
                    onClick={() => navigate(`/score/${project.id}`)}
                    className="flex items-center gap-3 px-3.5 pt-3.5 pb-2 text-left active:opacity-70 transition-opacity"
                  >
                    {project.scored
                      ? <CheckCircle2 className="w-4 h-4 text-primary shrink-0" />
                      : <Circle className="w-4 h-4 text-muted-foreground shrink-0" />
                    }
                    <p className="text-sm font-medium text-foreground flex-1 min-w-0 truncate">
                      {project.name}
                    </p>
                    <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0" />
                  </button>

                  {/* 第二行：编号 + 投票控件 */}
                  <div className="flex items-center gap-2 px-3.5 pb-3 pl-[calc(0.875rem+1rem+0.75rem)]">
                    <span className="text-xs text-muted-foreground shrink-0">编号 {project.number}</span>
                    <div className="flex-1" />

                    {/* 观众：点赞按钮 */}
                    {isAudience && (
                      <button
                        type="button"
                        disabled={busy || scoringClosed}
                        onClick={() => handleAudienceToggle(project)}
                        className={`shrink-0 flex items-center gap-1.5 px-2.5 h-7 rounded-sm border text-xs font-medium transition-all active:scale-95 disabled:opacity-40
                          ${project.audienceVoted
                            ? 'border-primary bg-primary text-primary-foreground'
                            : 'border-border bg-background text-muted-foreground hover:border-primary/50'
                          }`}
                        title={project.audienceVoted ? '取消投票' : '投票支持'}
                      >
                        <ThumbsUp className="w-3.5 h-3.5" />
                        {project.audienceVoted ? '已投票' : '投票'}
                      </button>
                    )}

                    {/* 评委：票数下拉（0 ~ max_votes） */}
                    {isJudge && (
                      <Select
                        disabled={busy || scoringClosed}
                        value={project.myVotes !== undefined ? String(project.myVotes) : ''}
                        onValueChange={(val) => handleJudgeVote(project, Number(val))}
                      >
                        <SelectTrigger
                          className={`shrink-0 w-[72px] h-7 text-xs font-bold font-mono px-2
                            ${project.scored ? 'border-primary text-primary' : ''}`}
                        >
                          <SelectValue placeholder="评分" />
                        </SelectTrigger>
                        <SelectContent>
                          {buildJudgeVoteOptions(judgeMaxVotes).map((v) => (
                            <SelectItem key={v} value={String(v)} className="font-mono">
                              {v} 票
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </ScoreLayout>
  );
}
