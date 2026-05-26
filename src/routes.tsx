import { Navigate } from 'react-router-dom';
import EventsPage from './pages/admin/EventsPage';
import WeightsPage from './pages/admin/WeightsPage';
import ScoringControlPage from './pages/admin/ScoringControlPage';
import StatsPage from './pages/admin/StatsPage';
import ExportPage from './pages/admin/ExportPage';
import ScorePage from './pages/score/ScorePage';
import ProjectListPage from './pages/score/ProjectListPage';
import AudienceEntryPage from './pages/score/AudienceEntryPage';
import JudgeEntryPage from './pages/score/JudgeEntryPage';
import PrintAudiencePage from './pages/admin/PrintAudiencePage';
import PrintJudgePage from './pages/admin/PrintJudgePage';
import type { ReactNode } from 'react';

export interface RouteConfig {
  name: string;
  path: string;
  element: ReactNode;
  visible?: boolean;
  public?: boolean;
}

export const routes: RouteConfig[] = [
  // 根路径重定向到管理端赛事管理
  {
    name: '首页',
    path: '/',
    element: <Navigate to="/admin/events" replace />,
    public: true,
  },
  // 管理端
  {
    name: '赛事管理',
    path: '/admin/events',
    element: <EventsPage />,
    public: true,
  },
  {
    name: '投票配置',
    path: '/admin/weights',
    element: <WeightsPage />,
    public: true,
  },
  {
    name: '打分控制',
    path: '/admin/scoring-control',
    element: <ScoringControlPage />,
    public: true,
  },
  {
    name: '实时统计',
    path: '/admin/stats',
    element: <StatsPage />,
    public: true,
  },
  {
    name: '数据导出',
    path: '/admin/export',
    element: <ExportPage />,
    public: true,
  },
  // 打印页（无侧边栏）
  {
    name: '观众投票打印页',
    path: '/admin/print/audience',
    element: <PrintAudiencePage />,
    public: true,
    visible: false,
  },
  {
    name: '评委投票打印页',
    path: '/admin/print/judge',
    element: <PrintJudgePage />,
    public: true,
    visible: false,
  },
  // 投票端入口（通用二维码）
  {
    name: '观众投票入口',
    path: '/enter/audience',
    element: <AudienceEntryPage />,
    public: true,
  },
  {
    name: '评委投票入口',
    path: '/enter/judge',
    element: <JudgeEntryPage />,
    public: true,
  },
  // 评分端（列表路由要放在动态路由前面）
  {
    name: '评分列表',
    path: '/score/list',
    element: <ProjectListPage />,
    public: true,
  },
  {
    name: '项目打分',
    path: '/score/:projectId',
    element: <ScorePage />,
    public: true,
  },
];
