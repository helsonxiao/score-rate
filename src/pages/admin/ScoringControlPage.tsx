import { useState, useEffect, useCallback } from 'react';
import AdminLayout from '@/components/layouts/AdminLayout';
import { Button } from '@/components/ui/button';
import { supabase } from '@/db/supabase';
import { toast } from 'sonner';
import QRCodeDataUrl from '@/components/ui/qrcodedataurl';
import { PlayCircle, StopCircle, Clock, RefreshCw, Users, ShieldCheck, Printer } from 'lucide-react';

type ScoringStatus = 'open' | 'closed';

interface StatusRecord {
  status: ScoringStatus;
  changedAt: string;
}

export default function ScoringControlPage() {
  const [status, setStatus] = useState<ScoringStatus>('closed');
  const [loading, setLoading] = useState(true);
  const [switching, setSwitching] = useState(false);
  const [history, setHistory] = useState<StatusRecord[]>([]);

  const loadStatus = useCallback(async () => {
    const { data } = await supabase
      .from('settings')
      .select('value, updated_at')
      .eq('key', 'scoring_status')
      .maybeSingle();
    if (data) {
      const s = data.value as ScoringStatus;
      setStatus(s);
      // 用 updated_at 构建简单历史
      setHistory((prev) => {
        const newEntry: StatusRecord = { status: s, changedAt: data.updated_at };
        if (prev.length === 0 || prev[0].changedAt !== data.updated_at) {
          return [newEntry, ...prev.slice(0, 9)];
        }
        return prev;
      });
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    loadStatus();
  }, [loadStatus]);

  const handleSwitch = async (newStatus: ScoringStatus) => {
    if (newStatus === status) {
      toast.info(newStatus === 'open' ? '投票已处于开启状态' : '投票已处于截止状态');
      return;
    }
    setSwitching(true);
    try {
      const now = new Date().toISOString();
      const { error } = await supabase
        .from('settings')
        .update({ value: newStatus, updated_at: now })
        .eq('key', 'scoring_status');
      if (error) { toast.error('操作失败，请重试'); return; }
      setStatus(newStatus);
      setHistory((prev) => [
        { status: newStatus, changedAt: now },
        ...prev.slice(0, 9),
      ]);
      toast.success(newStatus === 'open' ? '投票已开启，参与者可以开始投票' : '投票已截止，参与者无法继续提交');
    } finally {
      setSwitching(false);
    }
  };

  const isOpen = status === 'open';

  const audienceEntryUrl = `${window.location.origin}/enter/audience`;
  const judgeEntryUrl = `${window.location.origin}/enter/judge`;

  return (
    <AdminLayout>
      <div className="max-w-xl mx-auto space-y-6">
        {/* 页头 */}
        <div>
          <h1 className="text-xl font-bold text-foreground">投票控制</h1>
          <p className="text-sm text-muted-foreground mt-1">手动控制比赛投票的开启与截止</p>
        </div>

        {/* 状态卡片 */}
        <div
          className={`rounded-sm border-2 p-6 flex flex-col items-center gap-4 transition-colors ${
            loading
              ? 'border-border bg-muted/30'
              : isOpen
              ? 'border-primary bg-primary/5'
              : 'border-border bg-card'
          }`}
        >
          {loading ? (
            <div className="flex items-center gap-2 text-muted-foreground">
              <RefreshCw className="w-5 h-5 animate-spin" />
              <span className="text-sm">加载中…</span>
            </div>
          ) : (
            <>
              {/* 状态指示 */}
              <div className="flex items-center gap-3">
                <span
                  className={`inline-block w-3 h-3 rounded-full ${
                    isOpen ? 'bg-primary animate-pulse' : 'bg-muted-foreground'
                  }`}
                />
                <span className={`text-2xl font-bold ${isOpen ? 'text-primary' : 'text-muted-foreground'}`}>
                  {isOpen ? '投票进行中' : '投票已截止'}
                </span>
              </div>

              <p className="text-sm text-muted-foreground text-center text-pretty">
                {isOpen
                  ? '评委和观众现在可以通过扫描二维码进行投票，提交后实时生效。'
                  : '投票通道已关闭，参与者无法提交或修改任何投票。管理员仍可查看统计与导出数据。'}
              </p>

              {/* 操作按钮 */}
              <div className="flex gap-3 w-full">
                <Button
                  className="flex-1 h-11 gap-2"
                  disabled={switching || isOpen}
                  onClick={() => handleSwitch('open')}
                >
                  <PlayCircle className="w-4 h-4" />
                  开启投票
                </Button>
                <Button
                  variant="outline"
                  className="flex-1 h-11 gap-2"
                  disabled={switching || !isOpen}
                  onClick={() => handleSwitch('closed')}
                >
                  <StopCircle className="w-4 h-4" />
                  截止投票
                </Button>
              </div>
            </>
          )}
        </div>

        {/* 状态变更记录 */}
        {history.length > 0 && (
          <div className="bg-card border border-border rounded-sm p-4 space-y-3">
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">状态变更记录</p>
            <div className="space-y-2">
              {history.map((entry, i) => (
                <div key={i} className="flex items-center gap-3 text-sm">
                  <Clock className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                  <span
                    className={`font-medium shrink-0 ${
                      entry.status === 'open' ? 'text-primary' : 'text-muted-foreground'
                    }`}
                  >
                    {entry.status === 'open' ? '开启投票' : '截止投票'}
                  </span>
                  <span className="text-muted-foreground text-xs">
                    {new Date(entry.changedAt).toLocaleString('zh-CN', {
                      month: '2-digit',
                      day: '2-digit',
                      hour: '2-digit',
                      minute: '2-digit',
                      second: '2-digit',
                    })}
                  </span>
                  {i === 0 && (
                    <span className="ml-auto text-xs bg-muted text-muted-foreground px-1.5 py-0.5 rounded-sm shrink-0">
                      当前
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 投票入口二维码 */}
        <div className="bg-card border border-border rounded-sm p-5 space-y-4">
          <div>
            <p className="text-sm font-semibold text-foreground">投票入口二维码</p>
            <p className="text-xs text-muted-foreground mt-0.5">投屏或打印后供现场人员扫码进入投票</p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* 观众入口 */}
            <div className="flex flex-col items-center gap-3 p-4 bg-background border border-border rounded-sm">
              <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
                <Users className="w-4 h-4 text-primary" />
                观众投票入口
              </div>
              <div className="bg-white p-2 rounded-sm border border-border">
                <QRCodeDataUrl text={audienceEntryUrl} width={160} />
              </div>
              <p className="text-xs text-muted-foreground text-center break-all">{audienceEntryUrl}</p>
              <Button
                variant="outline"
                size="sm"
                className="w-full"
                onClick={() => {
                  navigator.clipboard.writeText(audienceEntryUrl);
                  toast.success('观众投票链接已复制');
                }}
              >
                复制链接
              </Button>
              <Button
                variant="ghost"
                size="sm"
                className="w-full gap-1.5 text-muted-foreground hover:text-foreground"
                onClick={() => window.open('/admin/print/audience', '_blank')}
              >
                <Printer className="w-3.5 h-3.5" />
                打开打印页
              </Button>
            </div>

            {/* 评委入口 */}
            <div className="flex flex-col items-center gap-3 p-4 bg-background border border-border rounded-sm">
              <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
                <ShieldCheck className="w-4 h-4 text-primary" />
                评委投票入口
              </div>
              <div className="bg-white p-2 rounded-sm border border-border">
                <QRCodeDataUrl text={judgeEntryUrl} width={160} />
              </div>
              <p className="text-xs text-muted-foreground text-center break-all">{judgeEntryUrl}</p>
              <Button
                variant="outline"
                size="sm"
                className="w-full"
                onClick={() => {
                  navigator.clipboard.writeText(judgeEntryUrl);
                  toast.success('评委投票链接已复制');
                }}
              >
                复制链接
              </Button>
              <Button
                variant="ghost"
                size="sm"
                className="w-full gap-1.5 text-muted-foreground hover:text-foreground"
                onClick={() => window.open('/admin/print/judge', '_blank')}
              >
                <Printer className="w-3.5 h-3.5" />
                打开打印页
              </Button>
            </div>
          </div>
        </div>
      </div>
    </AdminLayout>
  );
}
