import { useState, useEffect } from 'react';
import QRCodeDataUrl from '@/components/ui/qrcodedataurl';
import { Button } from '@/components/ui/button';
import { supabase } from '@/db/supabase';
import { Printer, ShieldCheck } from 'lucide-react';

const judgeUrl = `${window.location.origin}/enter/judge`;

export default function PrintJudgePage() {
  const [judgePassword, setJudgePassword] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    supabase.from('settings').select('value').eq('key', 'judge_password').maybeSingle()
      .then((settingsRes) => {
        const pwd = settingsRes.data?.value?.trim() ?? '';
        setJudgePassword(pwd || null);
        setLoaded(true);
      });
  }, []);

  if (!loaded) return null;

  // 根据是否设置了密码，决定步骤编号
  const nameStep = judgePassword ? 2 : 1;
  const voteStep = judgePassword ? 3 : 2;

  return (
    <div className="min-h-screen bg-white flex flex-col">
      {/* 打印时隐藏的操作栏 */}
      <div className="no-print flex items-center justify-between px-6 py-3 border-b border-border bg-background">
        <p className="text-sm text-muted-foreground">评委投票入口 · 打印预览</p>
        <Button size="sm" className="gap-2" onClick={() => window.print()}>
          <Printer className="w-4 h-4" />
          打印此页面
        </Button>
      </div>

      {/* 打印内容区 */}
      <div className="flex-1 flex items-center justify-center p-8 print-area">
        <div className="w-full max-w-sm flex flex-col items-center gap-6 text-center">
          {/* 标题 */}
          <div className="flex flex-col items-center gap-2">
            <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center">
              <ShieldCheck className="w-6 h-6 text-primary" />
            </div>
            <h1 className="text-2xl font-bold text-foreground tracking-tight">评委投票入口</h1>
            <p className="text-sm text-muted-foreground">AI大赛现场投票 · 评委专用</p>
          </div>

          {/* 分隔线 */}
          <div className="w-full border-t border-dashed border-border" />

          {/* 二维码 */}
          <div className="flex flex-col items-center gap-3">
            <div className="bg-white border-2 border-foreground/10 rounded-sm p-3">
              <QRCodeDataUrl text={judgeUrl} width={200} />
            </div>
            <p className="text-xs text-muted-foreground break-all font-mono">{judgeUrl}</p>
          </div>

          {/* 分隔线 */}
          <div className="w-full border-t border-dashed border-border" />

          {/* 验证流程 */}
          <div className="w-full text-left space-y-4">
            <p className="text-sm font-semibold text-foreground text-center">验证流程</p>

            {/* 第一步：密码（仅有密码时展示） */}
            {judgePassword && (
              <div className="border border-border rounded-sm p-4 space-y-2">
                <div className="flex items-center gap-2">
                  <span className="w-5 h-5 rounded-full bg-primary text-primary-foreground text-xs font-bold flex items-center justify-center shrink-0">1</span>
                  <span className="text-sm font-semibold text-foreground">评委密码验证</span>
                </div>
                <p className="text-xs text-muted-foreground pl-7">扫码进入后，输入以下密码：</p>
                <div className="ml-7 bg-muted rounded-sm px-3 py-2 flex items-center justify-between">
                  <span className="text-sm font-mono font-bold text-foreground tracking-widest">
                    {judgePassword}
                  </span>
                  <span className="text-xs text-muted-foreground">评委密码</span>
                </div>
              </div>
            )}

            {/* 姓名确认步骤 */}
            <div className="border border-border rounded-sm p-4 space-y-2">
              <div className="flex items-center gap-2">
                <span className="w-5 h-5 rounded-full bg-primary text-primary-foreground text-xs font-bold flex items-center justify-center shrink-0">{nameStep}</span>
                <span className="text-sm font-semibold text-foreground">评委身份确认</span>
              </div>
              <p className="text-xs text-muted-foreground pl-7">
                {judgePassword
                  ? <>密码验证通过后，输入您在系统中注册的<span className="font-medium text-foreground mx-0.5">真实姓名</span>完成认证。</>
                  : <>扫码进入后，直接输入您在系统中注册的<span className="font-medium text-foreground mx-0.5">真实姓名</span>即可完成认证。</>
                }
              </p>
            </div>

            {/* 投票步骤 */}
            <div className="border border-border rounded-sm p-4 space-y-2">
              <div className="flex items-center gap-2">
                <span className="w-5 h-5 rounded-full bg-primary text-primary-foreground text-xs font-bold flex items-center justify-center shrink-0">{voteStep}</span>
                <span className="text-sm font-semibold text-foreground">投票</span>
              </div>
              <p className="text-xs text-muted-foreground pl-7">
                认证成功后，在项目列表<span className="font-medium text-foreground">为每个项目投票</span>，综合评估业务适配度、AI 应用实操性、效率提升价值、演示流畅度。
              </p>
            </div>
          </div>

          {/* 底部提示 */}
          <div className="w-full border-t border-dashed border-border pt-4">
            <p className="text-xs text-muted-foreground text-center">
              {judgePassword
                ? '请妥善保管此页面，评委密码仅供评委使用'
                : '评委专用入口，请勿分享给观众'}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
