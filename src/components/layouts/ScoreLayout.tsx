import { Zap, ScanLine } from 'lucide-react';

function isWeChatBrowser(): boolean {
  return /MicroMessenger/i.test(navigator.userAgent);
}

// 本地开发时跳过微信校验
const IS_DEV = location.hostname === 'localhost' || location.hostname === '127.0.0.1';

export default function ScoreLayout({ children }: { children: React.ReactNode }) {
  const isWeChat = IS_DEV || isWeChatBrowser();

  if (!isWeChat) {
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center p-6">
        <div className="max-w-xs w-full flex flex-col items-center gap-5 text-center">
          <div className="w-16 h-16 rounded-full bg-muted flex items-center justify-center">
            <ScanLine className="w-8 h-8 text-muted-foreground" />
          </div>
          <div className="space-y-2">
            <p className="text-base font-semibold text-foreground">请在微信中打开</p>
            <p className="text-sm text-muted-foreground text-pretty">
              本投票系统仅支持在<span className="font-medium text-foreground mx-1">微信</span>内使用。
              请关闭此页面，使用微信扫描会场二维码后重新进入。
            </p>
          </div>
          <div className="w-full bg-card border border-border rounded-sm px-4 py-3 text-xs text-muted-foreground text-left space-y-1">
            <p className="font-medium text-foreground">如何操作：</p>
            <p>① 打开微信 → 点击右上角「+」</p>
            <p>② 选择「扫一扫」</p>
            <p>③ 扫描会场投票二维码</p>
          </div>
          <p className="mt-8 text-[10px] text-muted-foreground/40 font-light tracking-wider">
            本系统由新辰科创提供技术支持
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <header className="bg-card border-b border-border px-4 py-3 flex items-center gap-3 shrink-0">
        <div className="w-7 h-7 bg-primary rounded-sm flex items-center justify-center">
          <Zap className="w-4 h-4 text-primary-foreground" />
        </div>
        <div>
          <p className="text-sm font-semibold text-foreground leading-tight">AI大赛打分系统</p>
          <p className="text-xs text-muted-foreground leading-tight">现场评分专用</p>
        </div>
      </header>
      <main className="flex-1 flex flex-col">{children}</main>
      <footer className="py-4 text-center shrink-0">
        <p className="text-[10px] text-muted-foreground/40 font-light tracking-wider">
          本系统由新辰科创提供技术支持
        </p>
      </footer>
    </div>
  );
}
