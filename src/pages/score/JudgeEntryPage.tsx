import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import ScoreLayout from '@/components/layouts/ScoreLayout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Form, FormField, FormItem, FormLabel, FormControl, FormMessage } from '@/components/ui/form';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { supabase } from '@/db/supabase';
import { toast } from 'sonner';
import type { ScorerIdentity } from '@/types/index';
import { ShieldCheck, StopCircle, ArrowRight, CheckCircle2 } from 'lucide-react';

function getOrCreateSessionId(): string {
  const key = 'score_session_id';
  let id = localStorage.getItem(key);
  if (!id) {
    id = `sess_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
    localStorage.setItem(key, id);
  }
  return id;
}

function getScorerIdentity(): ScorerIdentity | null {
  try {
    const raw = localStorage.getItem('scorer_identity');
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
}

function setScorerIdentity(identity: ScorerIdentity) {
  localStorage.setItem('scorer_identity', JSON.stringify(identity));
}

const passwordSchema = z.object({
  password: z.string().min(1, '请输入密码'),
});
type PasswordValues = z.infer<typeof passwordSchema>;

const judgeNameSchema = z.object({
  judgeName: z.string().min(1, '请输入您的姓名'),
});
type JudgeNameValues = z.infer<typeof judgeNameSchema>;

export default function JudgeEntryPage() {
  const navigate = useNavigate();
  const [checking, setChecking] = useState(true);
  const [scoringClosed, setScoringClosed] = useState(false);
  const [step, setStep] = useState<'loading' | 'password' | 'judge_name' | 'done'>('loading');
  const [identity, setIdentity] = useState<ScorerIdentity | null>(null);
  // 记录管理员是否设置了密码，切换身份时依此决定起始步骤
  const [passwordRequired, setPasswordRequired] = useState(true);

  const sessionId = getOrCreateSessionId();

  const passwordForm = useForm<PasswordValues>({
    resolver: zodResolver(passwordSchema),
    defaultValues: { password: '' },
  });

  const judgeNameForm = useForm<JudgeNameValues>({
    resolver: zodResolver(judgeNameSchema),
    defaultValues: { judgeName: '' },
  });

  const checkStatus = useCallback(async () => {
    const [statusRes, pwdRes] = await Promise.all([
      supabase.from('settings').select('value').eq('key', 'scoring_status').maybeSingle(),
      supabase.from('settings').select('value').eq('key', 'judge_password').maybeSingle(),
    ]);
    const isClosed = !statusRes.data || statusRes.data.value === 'closed';
    setScoringClosed(isClosed);

    if (!isClosed) {
      // 密码配置
      const pwd = pwdRes.data?.value ?? '';
      const hasPwd = pwd.trim().length > 0;
      setPasswordRequired(hasPwd);

      // 若已有评委身份，直接跳到完成步骤
      const existing = getScorerIdentity();
      if (existing?.type === 'judge') {
        setIdentity(existing);
        setStep('done');
        setChecking(false);
        return;
      }
      
      // 无评委身份，根据是否有密码决定步骤
      setStep(hasPwd ? 'password' : 'judge_name');
    }
    setChecking(false);
  }, []);

  useEffect(() => { checkStatus(); }, [checkStatus]);

  const handlePasswordSubmit = async (values: PasswordValues) => {
    const { data } = await supabase
      .from('settings')
      .select('value')
      .eq('key', 'judge_password')
      .maybeSingle();
    if (data?.value !== values.password) {
      passwordForm.setError('password', { message: '密码错误，请重试' });
      return;
    }
    setStep('judge_name');
  };

  const handleJudgeNameSubmit = async (values: JudgeNameValues) => {
    const { data: judge } = await supabase
      .from('judges')
      .select('*')
      .eq('name', values.judgeName)
      .maybeSingle();
    if (!judge) {
      judgeNameForm.setError('judgeName', { message: '该姓名未注册为评委，请联系管理员添加' });
      return;
    }
    const newIdentity: ScorerIdentity = {
      type: 'judge',
      judgeId: judge.id,
      judgeName: judge.name,
      sessionId,
    };
    setScorerIdentity(newIdentity);
    setIdentity(newIdentity);
    toast.success(`欢迎，评委 ${judge.name}！`);
    setStep('done');
  };

  if (checking) {
    return (
      <ScoreLayout>
        <div className="flex items-center justify-center flex-1 p-6">
          <p className="text-sm text-muted-foreground">加载中…</p>
        </div>
      </ScoreLayout>
    );
  }

  if (scoringClosed) {
    return (
      <ScoreLayout>
        <div className="flex flex-col items-center justify-center flex-1 p-6 gap-4 text-center">
          <div className="w-16 h-16 rounded-full bg-muted flex items-center justify-center">
            <StopCircle className="w-8 h-8 text-muted-foreground" />
          </div>
          <div>
            <p className="text-base font-semibold text-foreground">投票尚未开启</p>
            <p className="text-sm text-muted-foreground mt-1">请等待管理员开启投票后再扫码进入</p>
          </div>
        </div>
      </ScoreLayout>
    );
  }

  return (
    <ScoreLayout>
      <div className="flex flex-col flex-1 p-4 gap-4 max-w-md mx-auto w-full">
        {/* 页头 */}
        <div className="flex items-center gap-3 pt-2">
          <div className="w-9 h-9 rounded-sm bg-primary/10 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5 text-primary" />
          </div>
          <div>
            <p className="text-base font-semibold text-foreground">评委投票入口</p>
            <p className="text-xs text-muted-foreground">请完成身份验证后进入投票</p>
          </div>
        </div>

        {/* 步骤：加载中 */}
        {step === 'loading' && (
          <div className="flex flex-col items-center justify-center p-12">
            <p className="text-sm text-muted-foreground">身份状态确认中…</p>
          </div>
        )}

        {/* 步骤：密码验证（仅当管理员设置了密码时展示） */}
        {step === 'password' && (
          <div className="bg-card border border-border rounded-sm p-5 space-y-4 shadow-card">
            <div>
              <p className="text-sm font-semibold text-foreground">评委密码验证</p>
              <p className="text-xs text-muted-foreground mt-0.5">请输入管理员提供的评委密码</p>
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
                <Button type="submit" className="w-full h-11 gap-2">
                  验证
                  <ArrowRight className="w-4 h-4" />
                </Button>
              </form>
            </Form>
          </div>
        )}

        {/* 步骤：姓名确认 */}
        {step === 'judge_name' && (
          <div className="bg-card border border-border rounded-sm p-5 space-y-4 shadow-card">
            <div>
              <p className="text-sm font-semibold text-foreground">评委身份确认</p>
              <p className="text-xs text-muted-foreground mt-0.5">请输入您在系统中注册的姓名</p>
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
                  {/* 仅当管理员设置了密码时才显示返回按钮 */}
                  {passwordRequired && (
                    <Button
                      type="button"
                      variant="outline"
                      className="flex-1"
                      onClick={() => { setStep('password'); judgeNameForm.reset(); }}
                    >
                      返回
                    </Button>
                  )}
                  <Button type="submit" className={passwordRequired ? "flex-1 gap-2" : "w-full h-12 gap-2"}>
                    确认
                    <ArrowRight className="w-4 h-4" />
                  </Button>
                </div>
              </form>
            </Form>
          </div>
        )}

        {/* 验证完成 */}
        {step === 'done' && identity && (
          <div className="flex flex-col gap-4">
            <div className="bg-card border-2 border-primary rounded-sm p-6 flex flex-col items-center gap-4 text-center shadow-card">
              <div className="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center">
                <CheckCircle2 className="w-8 h-8 text-primary" />
              </div>
              <div>
                <p className="text-lg font-bold text-foreground">身份验证成功</p>
                <p className="text-sm text-muted-foreground mt-1">
                  欢迎，<span className="font-semibold text-foreground">{identity.judgeName}</span> 评委
                </p>
              </div>
            </div>
            <Button
              className="w-full h-12 text-base font-semibold gap-2"
              onClick={() => navigate('/score/list')}
            >
              进入投票列表
              <ArrowRight className="w-5 h-5" />
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="text-muted-foreground"
              onClick={() => {
                localStorage.removeItem('scorer_identity');
                setIdentity(null);
                // 无密码时直接跳到姓名步骤，避免出现密码框
                setStep(passwordRequired ? 'password' : 'judge_name');
                passwordForm.reset();
                judgeNameForm.reset();
              }}
            >
              切换评委身份
            </Button>
          </div>
        )}
      </div>
    </ScoreLayout>
  );
}
