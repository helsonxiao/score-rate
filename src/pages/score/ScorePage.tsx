import { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import ScoreLayout from '@/components/layouts/ScoreLayout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Form, FormField, FormItem, FormLabel, FormControl, FormMessage } from '@/components/ui/form';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { supabase } from '@/db/supabase';
import { toast } from 'sonner';
import type { Project, ScoringEvent, Judge, Score, ScorerIdentity } from '@/types/index';
import { EVENT_TYPE_LABEL } from '@/types/index';
import { ArrowRight, CheckCircle2, ClipboardList, Info, StopCircle, ThumbsUp, ThumbsDown } from 'lucide-react';

// 生成 sessionId
function getOrCreateSessionId(): string {
  const key = 'score_session_id';
  let id = localStorage.getItem(key);
  if (!id) {
    id = `sess_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
    localStorage.setItem(key, id);
  }
  return id;
}

// 持久化身份信息
function getScorerIdentity(): ScorerIdentity | null {
  try {
    const raw = localStorage.getItem('scorer_identity');
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
}

function setScorerIdentity(identity: ScorerIdentity) {
  localStorage.setItem('scorer_identity', JSON.stringify(identity));
}

// ─── 身份步骤表单 ───────────────────────────────────────────────────
const passwordSchema = z.object({
  password: z.string().min(1, '请输入密码'),
});
type PasswordValues = z.infer<typeof passwordSchema>;

const judgeNameSchema = z.object({
  judgeName: z.string().min(1, '请输入您的姓名'),
});
type JudgeNameValues = z.infer<typeof judgeNameSchema>;

// ─── 评委投票表单（1~max_votes 整数票） ─────────────────────────────
const judgeVoteSchema = z.object({
  votes: z.number({ invalid_type_error: '请选择票数' })
    .int('必须为整数')
    .min(1, '最少 1 票'),
});
type JudgeVoteValues = z.infer<typeof judgeVoteSchema>;

export default function ScorePage() {
  const { projectId } = useParams<{ projectId: string }>();
  const navigate = useNavigate();

  const [project, setProject] = useState<Project | null>(null);
  const [event, setEvent] = useState<ScoringEvent | null>(null);
  const [identity, setIdentity] = useState<ScorerIdentity | null>(getScorerIdentity());
  const [existingScore, setExistingScore] = useState<Score | null>(null);
  const [judgeMaxVotes, setJudgeMaxVotes] = useState<number>(5); // 当前评委票数上限
  const [passwordRequired, setPasswordRequired] = useState(true);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [scoringClosed, setScoringClosed] = useState(false);

  // 观众投票状态：null=未加载, true=已投, false=未投
  const [audienceVoted, setAudienceVoted] = useState<boolean | null>(null);
  // 评委当前选中票数（-1 = 未选）
  const [selectedVotes, setSelectedVotes] = useState<number>(-1);

  const [step, setStep] = useState<'select' | 'password' | 'judge_name' | 'vote'>(() => {
    const existing = getScorerIdentity();
    return existing ? 'vote' : 'select';
  });

  const passwordForm = useForm<PasswordValues>({
    resolver: zodResolver(passwordSchema),
    defaultValues: { password: '' },
  });

  const judgeNameForm = useForm<JudgeNameValues>({
    resolver: zodResolver(judgeNameSchema),
    defaultValues: { judgeName: '' },
  });

  const judgeVoteForm = useForm<JudgeVoteValues>({
    resolver: zodResolver(judgeVoteSchema),
  });

  const sessionId = getOrCreateSessionId();

  const loadProjectData = useCallback(async () => {
    if (!projectId) { setLoading(false); return; }
    const [projRes, statusRes, pwdRes] = await Promise.all([
      supabase.from('projects').select('*').eq('id', projectId).maybeSingle(),
      supabase.from('settings').select('value').eq('key', 'scoring_status').maybeSingle(),
      supabase.from('settings').select('value').eq('key', 'judge_password').maybeSingle(),
    ]);
    if (!projRes.data) { setLoading(false); return; }
    setProject(projRes.data);
    setScoringClosed(statusRes.data?.value === 'closed');

    const hasPwd = (pwdRes.data?.value ?? '').trim().length > 0;
    setPasswordRequired(hasPwd);

    const { data: ev } = await supabase
      .from('events').select('*').eq('id', projRes.data.event_id).maybeSingle();
    setEvent(ev);

    // 若当前是评委身份，加载该评委的 max_votes
    const currentIdentity = getScorerIdentity();
    if (currentIdentity?.type === 'judge' && currentIdentity.judgeId) {
      const { data: judgeData } = await supabase
        .from('judges').select('max_votes').eq('id', currentIdentity.judgeId).maybeSingle();
      setJudgeMaxVotes(judgeData?.max_votes ?? 5);
    }

    setLoading(false);
  }, [projectId]);

  const loadExistingVote = useCallback(async () => {
    if (!projectId) return;
    const currentIdentity = getScorerIdentity();
    if (currentIdentity?.type === 'judge' && currentIdentity.judgeId) {
      // 评委：按 judge_id 查询，跨设备同步
      const { data } = await supabase
        .from('scores').select('*')
        .eq('project_id', projectId)
        .eq('judge_id', currentIdentity.judgeId)
        .eq('scorer_type', 'judge')
        .maybeSingle();
      if (data) {
        setExistingScore(data);
        setSelectedVotes(data.score);
        judgeVoteForm.setValue('votes', data.score);
      } else {
        setExistingScore(null);
      }
    } else if (sessionId) {
      // 观众：按 session_id 查询，绑定设备
      const { data } = await supabase
        .from('scores').select('*')
        .eq('project_id', projectId)
        .eq('session_id', sessionId)
        .eq('scorer_type', 'audience')
        .maybeSingle();
      if (data) {
        setExistingScore(data);
        setAudienceVoted(data.score === 1);
      } else {
        setExistingScore(null);
        setAudienceVoted(false);
      }
    }
  }, [projectId, sessionId, judgeVoteForm]);

  useEffect(() => { loadProjectData(); }, [loadProjectData]);

  useEffect(() => {
    if (step === 'vote') loadExistingVote();
  }, [step, loadExistingVote]);

  // 密码验证
  const handlePasswordSubmit = async (values: PasswordValues) => {
    const { data } = await supabase.from('settings').select('value')
      .eq('key', 'judge_password').maybeSingle();
    if (data?.value !== values.password) {
      passwordForm.setError('password', { message: '密码错误，请重试' });
      return;
    }
    setStep('judge_name');
  };

  // 评委姓名确认
  const handleJudgeNameSubmit = async (values: JudgeNameValues) => {
    const { data: judge } = await supabase.from('judges').select('*')
      .eq('name', values.judgeName).maybeSingle();
    if (!judge) {
      judgeNameForm.setError('judgeName', { message: '该姓名未注册为评委，请联系管理员添加' });
      return;
    }
    const newIdentity: ScorerIdentity = { type: 'judge', judgeId: judge.id, judgeName: judge.name, sessionId };
    setScorerIdentity(newIdentity);
    setIdentity(newIdentity);
    setStep('vote');
  };

  // 观众直接进入
  const handleAudienceSelect = async () => {
    const newIdentity: ScorerIdentity = { type: 'audience', sessionId };
    setScorerIdentity(newIdentity);
    setIdentity(newIdentity);
    setStep('vote');
  };

  // 评委提交票数（按 judge_id upsert，跨设备同步）
  // session_id 固定为 judge_{judgeId}，与设备 session 完全隔离，
  // 避免与同设备的观众记录在 (project_id, session_id) 唯一索引上产生冲突
  const handleJudgeVoteSubmit = async () => {
    if (!projectId || !identity || identity.type !== 'judge') return;
    if (scoringClosed) { toast.error('投票已截止，无法提交'); return; }
    if (selectedVotes < 1) { toast.error('请先选择投票票数'); return; }
    setSubmitting(true);
    try {
      const payload = {
        project_id: projectId,
        scorer_type: 'judge' as const,
        judge_id: identity.judgeId ?? null,
        session_id: `judge_${identity.judgeId}`, // 固定值，与设备 session 无关
        score: selectedVotes,
        submitted_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      const { error } = await supabase.from('scores')
        .upsert(payload, { onConflict: 'project_id,judge_id' });
      if (error) { toast.error('提交失败，请重试'); return; }
      toast.success(existingScore ? '票数已更新！' : '投票成功！');
      setSubmitted(true);
      await loadExistingVote();
    } finally {
      setSubmitting(false);
    }
  };

  // 观众投票/取消（upsert 覆盖）
  const handleAudienceVoteSubmit = async (vote: boolean) => {
    if (!projectId || !identity || identity.type !== 'audience') return;
    if (scoringClosed) { toast.error('投票已截止，无法提交'); return; }
    setSubmitting(true);
    try {
      const payload = {
        project_id: projectId,
        scorer_type: 'audience' as const,
        judge_id: null,
        session_id: sessionId,
        score: vote ? 1 : 0,
        submitted_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      const { error } = await supabase.from('scores')
        .upsert(payload, { onConflict: 'project_id,session_id' });
      if (error) { toast.error('提交失败，请重试'); return; }
      setAudienceVoted(vote);
      setExistingScore({ ...payload, id: existingScore?.id ?? '', judge: undefined, project: undefined });
      toast.success(vote ? '投票成功！' : '已取消投票');
    } finally {
      setSubmitting(false);
    }
  };

  // ── 加载中 ─────────────────────────────────────────────────────────
  if (loading) {
    return (
      <ScoreLayout>
        <div className="flex flex-col items-center justify-center flex-1 p-6">
          <div className="text-muted-foreground text-sm">加载中…</div>
        </div>
      </ScoreLayout>
    );
  }

  if (!project) {
    return (
      <ScoreLayout>
        <div className="flex flex-col items-center justify-center flex-1 p-6 text-center">
          <p className="text-lg font-semibold text-foreground">项目不存在</p>
          <p className="text-sm text-muted-foreground mt-2">二维码无效或项目已删除，请联系管理员</p>
        </div>
      </ScoreLayout>
    );
  }

  // ── 评委投票成功页 ─────────────────────────────────────────────────
  if (submitted && identity?.type === 'judge') {
    return (
      <ScoreLayout>
        <div className="flex flex-col items-center justify-center flex-1 p-6 text-center gap-4">
          <CheckCircle2 className="w-16 h-16 text-primary" />
          <div>
            <p className="text-lg font-semibold text-foreground">投票已提交</p>
            <p className="text-sm text-muted-foreground mt-1">
              {project.name} · 您投了{' '}
              <span className="text-primary font-bold">{selectedVotes} 票</span>
            </p>
          </div>
          <div className="flex flex-col gap-3 w-full max-w-xs">
            <Button onClick={() => setSubmitted(false)} variant="outline" className="w-full">
              修改票数
            </Button>
            <Button onClick={() => navigate(`/score/list${event ? `?tab=${event.type}` : ''}`)} className="w-full gap-2">
              <ClipboardList className="w-4 h-4" />
              查看全部项目
            </Button>
          </div>
        </div>
      </ScoreLayout>
    );
  }

  return (
    <ScoreLayout>
      <div className="flex flex-col flex-1 p-4 gap-4 max-w-md mx-auto w-full">
        {/* 项目信息卡 */}
        <div className="bg-card border border-border rounded-sm p-4 shadow-card">
          <div className="flex items-start gap-3">
            <div className="min-w-0 flex-1">
              <p className="text-xs text-muted-foreground mb-1">当前投票项目</p>
              <div className="flex items-start gap-2">
                <p className="text-lg font-bold text-foreground leading-snug flex-1 min-w-0">
                  {project.name}
                </p>
                {event && (
                  <Badge variant={event.type === 'team' ? 'default' : 'secondary'} className="shrink-0 mt-0.5">
                    {EVENT_TYPE_LABEL[event.type]}
                  </Badge>
                )}
              </div>
              <p className="text-sm text-muted-foreground mt-0.5">编号：{project.number}</p>
            </div>
          </div>
          {event && <p className="text-xs text-muted-foreground mt-2">{event.name}</p>}
        </div>

        {/* 步骤：身份选择 */}
        {step === 'select' && (
          <div className="flex flex-col gap-4">
            <p className="text-base font-semibold text-foreground">请选择您的身份</p>
            <button
              type="button"
              onClick={() => setStep(passwordRequired ? 'password' : 'judge_name')}
              className="flex items-center justify-between p-4 bg-card border-2 border-primary rounded-sm text-left active:scale-[0.98] transition-transform"
            >
              <div>
                <p className="text-sm font-semibold text-foreground">评委</p>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {passwordRequired ? '需要密码验证，支持多设备同步投票' : '输入姓名确认身份，支持多设备同步投票'}
                </p>
              </div>
              <ArrowRight className="w-5 h-5 text-primary shrink-0" />
            </button>
            <button
              type="button"
              onClick={handleAudienceSelect}
              className="flex items-center justify-between p-4 bg-card border border-border rounded-sm text-left active:scale-[0.98] transition-transform"
            >
              <div>
                <p className="text-sm font-semibold text-foreground">观众</p>
                <p className="text-xs text-muted-foreground mt-0.5">无需认证，可投 1 票或不投</p>
              </div>
              <ArrowRight className="w-5 h-5 text-muted-foreground shrink-0" />
            </button>
          </div>
        )}

        {/* 步骤：评委密码 */}
        {step === 'password' && (
          <div className="flex flex-col gap-4">
            <div>
              <p className="text-base font-semibold text-foreground">评委密码验证</p>
              <p className="text-xs text-muted-foreground mt-1">请输入评委专用密码</p>
            </div>
            <Form {...passwordForm}>
              <form onSubmit={passwordForm.handleSubmit(handlePasswordSubmit)} className="space-y-4">
                <FormField
                  control={passwordForm.control}
                  name="password"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>评委密码</FormLabel>
                      <FormControl>
                        <Input type="password" placeholder="请输入评委密码" autoFocus {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <div className="flex gap-2">
                  <Button type="button" variant="outline" onClick={() => { setStep('select'); passwordForm.reset(); }} className="flex-1">
                    返回
                  </Button>
                  <Button type="submit" className="flex-1">验证</Button>
                </div>
              </form>
            </Form>
          </div>
        )}

        {/* 步骤：评委姓名 */}
        {step === 'judge_name' && (
          <div className="flex flex-col gap-4">
            <div>
              <p className="text-base font-semibold text-foreground">评委身份确认</p>
              <p className="text-xs text-muted-foreground mt-1">请输入您在系统中注册的姓名</p>
            </div>
            <Form {...judgeNameForm}>
              <form onSubmit={judgeNameForm.handleSubmit(handleJudgeNameSubmit)} className="space-y-4">
                <FormField
                  control={judgeNameForm.control}
                  name="judgeName"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>您的姓名</FormLabel>
                      <FormControl>
                        <Input placeholder="请输入姓名" autoFocus {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <div className="flex gap-2">
                  <Button type="button" variant="outline" onClick={() => { setStep(passwordRequired ? 'password' : 'select'); judgeNameForm.reset(); }} className="flex-1">
                    返回
                  </Button>
                  <Button type="submit" className="flex-1">确认</Button>
                </div>
              </form>
            </Form>
          </div>
        )}

        {/* 步骤：投票 */}
        {step === 'vote' && identity && (
          <div className="flex flex-col gap-4">
            {/* 身份标识 */}
            <div className="flex items-center bg-accent border border-border rounded-sm px-3 py-2">
              <div className="text-xs">
                <span className="text-muted-foreground">当前身份：</span>
                <span className="font-semibold text-foreground ml-1">
                  {identity.type === 'judge' ? `评委 · ${identity.judgeName}` : '观众'}
                </span>
              </div>
            </div>

            {/* 投票截止提示 */}
            {scoringClosed && (
              <div className="flex items-center gap-2 bg-destructive/10 border border-destructive/30 rounded-sm px-3 py-3 text-sm text-destructive">
                <StopCircle className="w-4 h-4 shrink-0" />
                <span>投票已截止，无法提交或修改</span>
              </div>
            )}

            {/* ─── 评委投票区域 ─────────────────────────────────── */}
            {identity.type === 'judge' && (
              <>
                {/* 投票说明 */}
                <div className="bg-card border border-border rounded-sm px-4 py-3 space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                    <Info className="w-3.5 h-3.5 text-primary shrink-0" />
                    投票说明
                  </div>
                  <p className="text-xs text-muted-foreground">
                    结合以下维度综合评判，1 票最低，{judgeMaxVotes} 票最高
                  </p>
                  <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 mt-1">
                    {[
                      { label: '业务适配度', desc: '方案与实际业务场景的契合程度' },
                      { label: 'AI应用实操性', desc: '技术落地的可行性与成熟度' },
                      { label: '效率提升价值', desc: '对工作效率的实际提升效果' },
                      { label: '演示表达流畅度', desc: '讲解清晰度与现场表达能力' },
                    ].map((item) => (
                      <div key={item.label}>
                        <p className="text-xs font-medium text-foreground">{item.label}</p>
                        <p className="text-xs text-muted-foreground leading-tight">{item.desc}</p>
                      </div>
                    ))}
                  </div>
                </div>

                {existingScore && (
                  <div className="bg-muted/50 border border-border rounded-sm px-3 py-2 text-xs text-muted-foreground">
                    您已投票：<span className="font-semibold text-foreground">{existingScore.score} 票</span>，当前为修改模式
                  </div>
                )}

                {/* 1~maxVotes 票数选择（动态，不含 0） */}
                <div className="bg-card border border-border rounded-sm p-4 space-y-3">
                  <p className="text-sm font-medium text-foreground">
                    选择票数
                    {selectedVotes >= 1 && (
                      <span className="ml-2 text-primary font-bold text-lg font-mono">{selectedVotes}</span>
                    )}
                  </p>
                  <div className="grid grid-cols-5 gap-2">
                    {Array.from({ length: judgeMaxVotes }, (_, i) => i + 1).map((v) => (
                      <button
                        key={v}
                        type="button"
                        disabled={scoringClosed}
                        onClick={() => setSelectedVotes(v)}
                        className={`h-11 rounded-sm text-sm font-bold font-mono border-2 transition-all active:scale-[0.96] disabled:opacity-40 disabled:cursor-not-allowed
                          ${selectedVotes === v
                            ? 'border-primary bg-primary text-primary-foreground'
                            : 'border-border bg-background text-foreground hover:border-primary/50'
                          }`}
                      >
                        {v}
                      </button>
                    ))}
                  </div>
                  <div className="flex justify-between text-xs text-muted-foreground px-0.5">
                    <span>← 较少推荐</span>
                    <span>强烈推荐 →</span>
                  </div>
                </div>

                <Button
                  onClick={handleJudgeVoteSubmit}
                  disabled={submitting || scoringClosed || selectedVotes < 1}
                  className="w-full h-12 text-base font-semibold"
                >
                  {submitting ? '提交中…' : existingScore ? '确认修改' : '提交投票'}
                </Button>
              </>
            )}

            {/* ─── 观众投票区域 ─────────────────────────────────── */}
            {identity.type === 'audience' && (
              <div className="flex flex-col gap-4">
                <div className="bg-card border border-border rounded-sm px-4 py-3">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground mb-1">
                    <Info className="w-3.5 h-3.5 text-primary shrink-0" />
                    投票说明
                  </div>
                  <p className="text-xs text-muted-foreground">每位观众可对本项目投 1 票，可随时取消。</p>
                </div>

                {/* 当前状态 */}
                <div className={`rounded-sm border-2 p-6 flex flex-col items-center gap-3 transition-colors ${
                  audienceVoted ? 'border-primary bg-primary/5' : 'border-border bg-card'
                }`}>
                  <div className={`w-16 h-16 rounded-full flex items-center justify-center ${
                    audienceVoted ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground'
                  }`}>
                    {audienceVoted
                      ? <ThumbsUp className="w-8 h-8" />
                      : <ThumbsDown className="w-8 h-8" />
                    }
                  </div>
                  <p className={`text-base font-semibold ${audienceVoted ? 'text-primary' : 'text-muted-foreground'}`}>
                    {audienceVoted ? '已投票' : '未投票'}
                  </p>
                </div>

                <div className="flex gap-3">
                  <Button
                    className="flex-1 h-12 gap-2"
                    disabled={submitting || scoringClosed || audienceVoted === true}
                    onClick={() => handleAudienceVoteSubmit(true)}
                  >
                    <ThumbsUp className="w-4 h-4" />
                    投票支持
                  </Button>
                  <Button
                    variant="outline"
                    className="flex-1 h-12 gap-2"
                    disabled={submitting || scoringClosed || !audienceVoted}
                    onClick={() => handleAudienceVoteSubmit(false)}
                  >
                    <ThumbsDown className="w-4 h-4" />
                    取消投票
                  </Button>
                </div>
              </div>
            )}

            <Button
              variant="ghost"
              size="sm"
              className="gap-2 text-muted-foreground hover:text-foreground"
              onClick={() => navigate(`/score/list${event ? `?tab=${event.type}` : ''}`)}
            >
              <ClipboardList className="w-4 h-4" />
              查看全部项目
            </Button>
          </div>
        )}
      </div>
    </ScoreLayout>
  );
}
