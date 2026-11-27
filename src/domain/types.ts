export type ThemeMode = 'system' | 'light' | 'dark';
export type MotifKey = 'sandglass' | 'tide' | 'meridian';
export type MotionMode = 'system' | 'full' | 'reduce';
export type SoundMode = 'off' | 'sand' | 'rain' | 'deep';
export type NavView = 'today' | 'projects' | 'calendar' | 'telemetry' | 'notes' | 'settings';

export type ProjectStatus = 'planned' | 'active' | 'blocked' | 'done';
export type TaskPriority = 'low' | 'medium' | 'high';
export type TaskBoardStatus = 'todo' | 'doing' | 'review' | 'done';
export type DeliverableStatus = 'not_started' | 'in_progress' | 'review' | 'delivered' | 'rework';
export type RecurrenceRule = 'none' | 'daily' | 'weekly' | 'monthly';
export type FocusMode = 'pomodoro' | 'stopwatch';
export type NoteTemplate = 'quick' | 'meeting' | 'experiment' | 'literature';
export type ReadingStatus = 'unread' | 'reading' | 'read';

export interface ProjectLink {
  id: string;
  label: string;
  url: string;
  kind: 'repo' | 'doc' | 'paper' | 'env' | 'other';
}

export interface LocalResource {
  id: string;
  label: string;
  path: string;
  kind: 'folder' | 'file';
}

export interface Deliverable {
  id: string;
  milestoneId: string | null;
  title: string;
  status: DeliverableStatus;
  targetDate: string | null;
  outcomeNote: string;
  linkUrl: string;
  localPath: string;
  updatedAt: number;
}

export interface Milestone {
  id: string;
  title: string;
  startDate: string; // YYYY-MM-DD
  date: string; // YYYY-MM-DD (phase target / end date)
  done: boolean;
  summary: string; // 阶段性总结与结论
}

export interface Project {
  id: string;
  title: string;
  description: string;
  stakeholder: string; // 作用企业 / 客户 / 课题组 / 投稿目标
  tag: string;
  color: string;
  status: ProjectStatus;
  startDate: string; // YYYY-MM-DD
  deadline: string | null;
  resumeNote: string; // 上次停手位置或切入上下文
  links: ProjectLink[];
  localPaths: LocalResource[];
  deliverables: Deliverable[];
  milestones: Milestone[];
  createdAt: number;
  updatedAt: number;
}

export interface Subtask {
  id: string;
  title: string;
  done: boolean;
}

export interface Task {
  id: string;
  title: string;
  notes: string;
  projectId: string | null;
  milestoneId: string | null;
  deliverableId: string | null;
  boardStatus: TaskBoardStatus;
  done: boolean;
  isFocus: boolean;
  priority: TaskPriority;
  dueDate: string | null;
  scheduledDate: string | null;
  scheduledStart: string | null; // HH:mm
  scheduledEnd: string | null; // HH:mm
  estimatedMinutes: number;
  actualMinutes: number;
  deferCount: number;
  subtasks: Subtask[];
  recurrence: RecurrenceRule;
  isQuickWin: boolean;
  completedAt: number | null;
  createdAt: number;
  updatedAt: number;
}

export interface FocusSession {
  id: string;
  taskId: string | null;
  projectId: string | null;
  taskTitle: string;
  mode: FocusMode;
  durationMinutes: number;
  distractions: number;
  distractionReasons: string[];
  startedAt: number;
  endedAt: number;
}

export interface DailyReview {
  date: string; // YYYY-MM-DD
  winNote: string;
  blockerNote: string;
  nextStepNote: string;
  mood: number; // 1..5
  updatedAt: number;
}

export interface LiteratureMeta {
  authors: string;
  year: number | null;
  doi: string;
  url: string;
  readingStatus: ReadingStatus;
}

export interface NoteItem {
  id: string;
  title: string;
  content: string;
  projectId: string | null;
  template: NoteTemplate;
  literature?: LiteratureMeta | null;
  createdAt: number;
  updatedAt: number;
}

export interface StatusBarConfig {
  showFocusTimer: boolean;
  showTodayProgress: boolean;
  showNextEvent: boolean;
  showPinnedDdl: boolean;
  showTodayHours: boolean;
  density: 'compact' | 'standard' | 'icon';
  pinnedDdlProjectId: string | null;
}

export interface AppSettings {
  displayName: string;
  themeMode: ThemeMode;
  motif: MotifKey;
  motion: MotionMode;
  soundMode: SoundMode;
  /** 白噪音开关打开时恢复的音色（不随静音丢失） */
  preferredSound: Exclude<SoundMode, 'off'>;
  dailyGoalHours: number;
  /** 首页形态：意境态 / 推进态（记住上次） */
  homeMode: 'calm' | 'detail';
  /** 是否已走过首次启动引导 */
  onboarded: boolean;
  pomodoroMinutes: number;
  reviewReminderTime: string;
  notificationsEnabled: boolean;
  closeToTray: boolean;
  autoLaunch: boolean;
  statusBar: StatusBarConfig;
}

export interface SandglassSnapshot {
  projects: Project[];
  tasks: Task[];
  focusSessions: FocusSession[];
  dailyReviews: DailyReview[];
  notes: NoteItem[];
  settings: AppSettings;
}

/**
 * 计时器唯一事实源（桌面端由 Rust 持有，浏览器预览由前端内存模拟）。
 * 已用时长 = accumulatedMs + (running ? now - resumedAt : 0)，按墙钟推算，不依赖前端定时器。
 */
export interface TimerSnapshot {
  running: boolean;
  mode: FocusMode;
  taskId: string | null;
  targetSeconds: number;
  accumulatedMs: number;
  resumedAt: number | null;
  startedAt: number | null;
  distractions: number;
  distractionReasons: string[];
  revision: number;
}

/** 一轮已结束（手动结束 / 倒计时到点 / 被新一轮顶替）的专注，由取走它的窗口负责写入记录 */
export interface CompletedFocus {
  taskId: string | null;
  mode: FocusMode;
  startedAt: number;
  endedAt: number;
  elapsedSeconds: number;
  distractions: number;
  distractionReasons: string[];
  auto: boolean;
}

export const PROJECT_STATUS_LABEL: Record<ProjectStatus, string> = {
  planned: '规划中',
  active: '推进中',
  blocked: '阻塞等待',
  done: '已完成',
};

export const TASK_BOARD_LABEL: Record<TaskBoardStatus, string> = {
  todo: '待开始',
  doing: '进行中',
  review: '待核验',
  done: '已完成',
};

export const DELIVERABLE_STATUS_LABEL: Record<DeliverableStatus, string> = {
  not_started: '未启动',
  in_progress: '推进中',
  review: '待验收',
  delivered: '已交付',
  rework: '需返工',
};

export const LINK_KIND_LABEL: Record<ProjectLink['kind'], string> = {
  repo: '仓库',
  doc: '文档',
  paper: '论文',
  env: '环境',
  other: '链接',
};

export const NOTE_TEMPLATE_LABEL: Record<NoteTemplate, string> = {
  quick: '随手记',
  meeting: '会议纪要',
  experiment: '实验记录',
  literature: '文献书签',
};

export const READING_STATUS_LABEL: Record<ReadingStatus, string> = {
  unread: '待读',
  reading: '在读',
  read: '已读',
};
