import QRCodeDataUrl from '@/components/ui/qrcodedataurl';
import { Button } from '@/components/ui/button';
import { Printer, Users } from 'lucide-react';

const audienceUrl = `${window.location.origin}/enter/audience`;

export default function PrintAudiencePage() {
  return (
    <div className="min-h-screen bg-white flex flex-col">
      {/* 打印时隐藏的操作栏 */}
      <div className="no-print flex items-center justify-between px-6 py-3 border-b border-border bg-background">
        <p className="text-sm text-muted-foreground">观众投票入口 · 打印预览</p>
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
              <Users className="w-6 h-6 text-primary" />
            </div>
            <h1 className="text-2xl font-bold text-foreground tracking-tight">观众投票入口</h1>
            <p className="text-sm text-muted-foreground">AI大赛现场投票 · 观众专用</p>
          </div>

          {/* 分隔线 */}
          <div className="w-full border-t border-dashed border-border" />

          {/* 二维码 */}
          <div className="flex flex-col items-center gap-3">
            <div className="bg-white border-2 border-foreground/10 rounded-sm p-3">
              <QRCodeDataUrl text={audienceUrl} width={200} />
            </div>
            <p className="text-xs text-muted-foreground break-all font-mono">{audienceUrl}</p>
          </div>

          {/* 分隔线 */}
          <div className="w-full border-t border-dashed border-border" />

          {/* 使用说明 */}
          <div className="w-full text-left space-y-3">
            <p className="text-sm font-semibold text-foreground text-center">使用说明</p>
            <div className="space-y-2">
              {[
                { step: '①', text: '使用微信扫描上方二维码' },
                { step: '②', text: '点击"进入投票"，系统自动识别观众身份' },
                { step: '③', text: '在项目列表中选择您支持的项目进行投票' },
                { step: '④', text: '每个项目可投 1 票，支持随时取消' },
              ].map(({ step, text }) => (
                <div key={step} className="flex items-start gap-3">
                  <span className="text-sm font-bold text-primary shrink-0 w-5">{step}</span>
                  <span className="text-sm text-foreground">{text}</span>
                </div>
              ))}
            </div>
          </div>

          {/* 底部提示 */}
          <div className="w-full border-t border-dashed border-border pt-4">
            <p className="text-xs text-muted-foreground">
              每台设备与浏览器绑定唯一投票身份，防止重复投票
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
