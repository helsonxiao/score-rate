import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import ScoreLayout from '@/components/layouts/ScoreLayout';
import { Button } from '@/components/ui/button';
import { supabase } from '@/db/supabase';
import { Users, StopCircle, ArrowRight } from 'lucide-react';

function getOrCreateSessionId(): string {
  const key = 'score_session_id';
  let id = localStorage.getItem(key);
  if (!id) {
    id = `sess_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
    localStorage.setItem(key, id);
  }
  return id;
}

export default function AudienceEntryPage() {
  const navigate = useNavigate();
  const [checking, setChecking] = useState(true);
  const [scoringClosed, setScoringClosed] = useState(false);

  useEffect(() => {
    const init = async () => {
      const { data } = await supabase
        .from('settings')
        .select('value')
        .eq('key', 'scoring_status')
        .maybeSingle();

      const isClosed = !data || data.value === 'closed';
      setScoringClosed(isClosed);

      if (!isClosed) {
        const sessionId = getOrCreateSessionId();

        // 扫观众入口二维码 → 无论之前是什么身份，一律切换为观众
        // 评委票按 judge_id 存储，观众票按 session_id 存储，两套数据互不干扰，无需清理
        const identity = { type: 'audience', sessionId };
        localStorage.setItem('scorer_identity', JSON.stringify(identity));
      }
      setChecking(false);
    };
    init();
  }, []);

  const handleEnter = () => {
    navigate('/score/list');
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
      <div className="flex flex-col flex-1 p-4 gap-6 max-w-md mx-auto w-full justify-center">
        {/* 欢迎卡片 */}
        <div className="bg-card border-2 border-primary rounded-sm p-6 flex flex-col items-center gap-4 text-center shadow-card">
          <div className="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center">
            <Users className="w-8 h-8 text-primary" />
          </div>
          <div>
            <p className="text-lg font-bold text-foreground">欢迎参与投票</p>
            <p className="text-sm text-muted-foreground mt-1.5 text-pretty">
              您将以<span className="font-semibold text-foreground mx-1">观众</span>身份参与本次 AI 大赛投票，
              每个项目可投 1 票，支持随时取消。
            </p>
          </div>
        </div>

        <Button
          className="w-full h-12 text-base font-semibold gap-2"
          onClick={handleEnter}
        >
          进入投票
          <ArrowRight className="w-5 h-5" />
        </Button>

        <p className="text-xs text-muted-foreground text-center">
          每台设备与浏览器绑定唯一投票身份，防止重复投票
        </p>
      </div>
    </ScoreLayout>
  );
}
