import { useState } from 'react';
import AdminLayout from '@/components/layouts/AdminLayout';
import { Button } from '@/components/ui/button';
import { supabase } from '@/db/supabase';
import { toast } from 'sonner';
import type { ScoringEvent, Project, Judge, Score } from '@/types/index';
import { EVENT_TYPE_LABEL } from '@/types/index';
import * as XLSX from 'xlsx';
import { Download, FileSpreadsheet } from 'lucide-react';

type ExportContent = 'ranking' | 'detail' | 'raw';
type FilterType = 'all' | 'team' | 'individual';

const EXPORT_CONTENT_LABELS: Record<ExportContent, string> = {
  ranking: '排行榜',
  detail: '详细票数报表',
  raw: '原始投票数据',
};

const FILTER_LABELS: Record<FilterType, string> = {
  all: '全部',
  team: '团队赛',
  individual: '个人赛',
};

// 计算有效观众票数（绝对上限）
function calcEffectiveAudience(audienceCount: number, maxVotes: number): number {
  return Math.min(audienceCount, maxVotes);
}

export default function ExportPage() {
  const [exportContent, setExportContent] = useState<ExportContent>('ranking');
  const [filterType, setFilterType] = useState<FilterType>('all');
  const [loading, setLoading] = useState(false);

  const handleExport = async () => {
    setLoading(true);
    try {
      const [eventsRes, projectsRes, judgesRes, scoresRes, settingsRes] = await Promise.all([
        supabase.from('events').select('*'),
        supabase.from('projects').select('*').order('number'),
        supabase.from('judges').select('*'),
        supabase.from('scores').select('*').order('updated_at'),
        supabase.from('settings').select('*'),
      ]);

      const events: ScoringEvent[] = eventsRes.data ?? [];
      const projects: Project[] = projectsRes.data ?? [];
      const judges: Judge[] = judgesRes.data ?? [];
      const allScores: Score[] = scoresRes.data ?? [];
      const settingsMap: Record<string, string> = {};
      for (const s of settingsRes.data ?? []) settingsMap[s.key] = s.value;

      // 观众最大票数上限，默认 100
      const maxVotes = Number(settingsMap.audience_max_votes ?? 100);
      const judgeMap = new Map(judges.map((j) => [j.id, j]));
      const eventMap = new Map(events.map((e) => [e.id, e]));

      // 计算某项目的票数汇总
      const calcVotes = (projectId: string) => {
        const projectScores = allScores.filter((s) => s.project_id === projectId);
        const judgeEntries = projectScores.filter((s) => s.scorer_type === 'judge' && s.judge_id);
        const audienceEntries = projectScores.filter((s) => s.scorer_type === 'audience');
        const judge_votes = judgeEntries.reduce((sum, s) => sum + s.score, 0);
        const audience_actual = audienceEntries.filter((s) => s.score === 1).length;
        const audience_effective = calcEffectiveAudience(audience_actual, maxVotes);
        const total = judge_votes + audience_effective;
        return { judge_votes, audience_actual, audience_effective, total };
      };

      // 按类型过滤项目
      const filteredProjects = projects.filter((p) => {
        const ev = eventMap.get(p.event_id);
        if (!ev) return false;
        if (filterType === 'all') return true;
        return ev.type === filterType;
      });

      if (filteredProjects.length === 0) {
        toast.warning('暂无数据可导出');
        setLoading(false);
        return;
      }

      const wb = XLSX.utils.book_new();

      if (exportContent === 'ranking') {
        const rows = filteredProjects.map((project) => ({
          project,
          event: eventMap.get(project.event_id),
          ...calcVotes(project.id),
        }));
        rows.sort((a, b) => {
          if (b.total !== a.total) return b.total - a.total;
          return a.project.number.localeCompare(b.project.number, undefined, { numeric: true });
        });

        const data = [
          ['排名', '项目编号', '项目名称', '赛事名称', '赛事类型', '评委总票数', `有效观众票(上限${maxVotes}票)`, '观众实际票数', '最终总票数'],
          ...rows.map((r, i) => [
            i + 1,
            r.project.number,
            r.project.name,
            r.event?.name ?? '',
            r.event ? EVENT_TYPE_LABEL[r.event.type] : '',
            r.judge_votes,
            r.audience_effective,
            r.audience_actual,
            r.total,
          ]),
        ];
        const ws = XLSX.utils.aoa_to_sheet(data);
        XLSX.utils.book_append_sheet(wb, ws, '排行榜');

      } else if (exportContent === 'detail') {
        const data: (string | number)[][] = [
          [
            '项目编号', '项目名称', '赛事名称', '赛事类型',
            '最终总票数', '评委总票数', `有效观众票(上限${maxVotes}票)`, '观众实际票数',
            ...judges.map((j) => `评委-${j.name}`),
          ],
        ];
        for (const project of filteredProjects) {
          const ev = eventMap.get(project.event_id);
          const projectScores = allScores.filter((s) => s.project_id === project.id);
          const judgeVotesByJudge = judges.map((j) => {
            const s = projectScores.find((sc) => sc.scorer_type === 'judge' && sc.judge_id === j.id);
            return s !== undefined ? s.score : '';
          });
          const { judge_votes, audience_actual, audience_effective, total } = calcVotes(project.id);
          data.push([
            project.number,
            project.name,
            ev?.name ?? '',
            ev ? EVENT_TYPE_LABEL[ev.type] : '',
            total,
            judge_votes,
            audience_effective,
            audience_actual,
            ...judgeVotesByJudge,
          ]);
        }
        const ws = XLSX.utils.aoa_to_sheet(data);
        XLSX.utils.book_append_sheet(wb, ws, '详细票数报表');

      } else {
        // 原始投票数据
        const projectMap = new Map(projects.map((p) => [p.id, p]));
        const filteredProjectIds = new Set(filteredProjects.map((p) => p.id));
        const filteredScores = allScores.filter((s) => filteredProjectIds.has(s.project_id));

        if (filteredScores.length === 0) {
          toast.warning('暂无投票数据可导出');
          setLoading(false);
          return;
        }

        const data = [
          ['投票时间', '项目编号', '项目名称', '赛事名称', '赛事类型', '投票者类型', '评委姓名', '票数/状态'],
          ...filteredScores.map((s) => {
            const project = projectMap.get(s.project_id);
            const ev = project ? eventMap.get(project.event_id) : null;
            const judge = s.judge_id ? judgeMap.get(s.judge_id) : null;
            const voteDisplay = s.scorer_type === 'judge'
              ? `${s.score} 票`
              : s.score === 1 ? '已投票' : '已取消';
            return [
              new Date(s.updated_at).toLocaleString('zh-CN'),
              project?.number ?? '',
              project?.name ?? '',
              ev?.name ?? '',
              ev ? EVENT_TYPE_LABEL[ev.type] : '',
              s.scorer_type === 'judge' ? '评委' : '观众',
              judge?.name ?? (s.scorer_type === 'audience' ? '—' : '未知'),
              voteDisplay,
            ];
          }),
        ];
        const ws = XLSX.utils.aoa_to_sheet(data);
        XLSX.utils.book_append_sheet(wb, ws, '原始投票数据');
      }

      const fileName = `AI大赛_${EXPORT_CONTENT_LABELS[exportContent]}_${FILTER_LABELS[filterType]}_${new Date().toLocaleDateString('zh-CN').replace(/\//g, '-')}.xlsx`;
      XLSX.writeFile(wb, fileName);
      toast.success('导出成功');
    } catch {
      toast.error('导出失败，请重试');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AdminLayout>
      <div className="space-y-6 max-w-xl">
        <div>
          <h1 className="text-xl font-semibold text-foreground">数据导出</h1>
          <p className="text-sm text-muted-foreground mt-1">导出排行榜、详细报表或原始投票数据至Excel</p>
        </div>

        {/* 导出内容 */}
        <div className="bg-card border border-border rounded-sm shadow-card p-4 space-y-3">
          <p className="text-sm font-semibold">导出内容</p>
          <div className="space-y-2">
            {(Object.keys(EXPORT_CONTENT_LABELS) as ExportContent[]).map((key) => (
              <label
                key={key}
                className={`flex items-start gap-3 p-3 rounded-sm border cursor-pointer transition-colors ${
                  exportContent === key
                    ? 'border-primary bg-accent'
                    : 'border-border bg-background hover:bg-muted/30'
                }`}
              >
                <input
                  type="radio"
                  name="exportContent"
                  value={key}
                  checked={exportContent === key}
                  onChange={() => setExportContent(key)}
                  className="mt-0.5 accent-primary"
                />
                <div>
                  <p className="text-sm font-medium">{EXPORT_CONTENT_LABELS[key]}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {key === 'ranking' && '项目排名、名称、编号、评委总票、有效观众票、最终总票'}
                    {key === 'detail' && '项目信息、每位评委票数、观众实际票数与有效票数、最终总票'}
                    {key === 'raw' && '每条投票记录的投票者身份、票数/状态、时间'}
                  </p>
                </div>
              </label>
            ))}
          </div>
        </div>

        {/* 赛事类型 */}
        <div className="bg-card border border-border rounded-sm shadow-card p-4 space-y-3">
          <p className="text-sm font-semibold">赛事范围</p>
          <div className="flex gap-2 flex-wrap">
            {(Object.keys(FILTER_LABELS) as FilterType[]).map((key) => (
              <Button
                key={key}
                variant={filterType === key ? 'default' : 'outline'}
                size="sm"
                className="h-8 text-xs"
                onClick={() => setFilterType(key)}
              >
                {FILTER_LABELS[key]}
              </Button>
            ))}
          </div>
        </div>

        {/* 导出按钮 */}
        <Button onClick={handleExport} disabled={loading} className="w-full gap-2 h-11">
          {loading ? (
            <>
              <FileSpreadsheet className="w-4 h-4 animate-spin" />
              生成中…
            </>
          ) : (
            <>
              <Download className="w-4 h-4" />
              导出 Excel
            </>
          )}
        </Button>
      </div>
    </AdminLayout>
  );
}
