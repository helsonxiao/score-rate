export interface Option {
  label: string;
  value: string;
  icon?: React.ComponentType<{ className?: string }>;
  withCount?: boolean;
}

// AI大赛打分系统类型定义

export type EventType = 'team' | 'individual';
export type ScorerType = 'judge' | 'audience';

export interface ScoringEvent {
  id: string;
  name: string;
  type: EventType;
  created_at: string;
}

export interface Project {
  id: string;
  event_id: string;
  name: string;
  number: string;
  created_at: string;
  event?: ScoringEvent;
}

export interface Judge {
  id: string;
  name: string;
  weight: number;
  max_votes: number; // 该评委最多可投票数（0~max_votes）
  created_at: string;
}

export interface Score {
  id: string;
  project_id: string;
  scorer_type: ScorerType;
  judge_id: string | null;
  session_id: string;
  score: number;
  submitted_at: string;
  updated_at: string;
  judge?: Judge;
  project?: Project;
}

export interface Setting {
  id: string;
  key: string;
  value: string;
  updated_at: string;
}

// 评分者在本地会话中的身份信息
export interface ScorerIdentity {
  type: ScorerType;
  judgeId?: string;
  judgeName?: string;
  sessionId: string;
}

export const EVENT_TYPE_LABEL: Record<EventType, string> = {
  team: '团队赛',
  individual: '个人赛',
};

export const SCORER_TYPE_LABEL: Record<ScorerType, string> = {
  judge: '评委',
  audience: '观众',
};
