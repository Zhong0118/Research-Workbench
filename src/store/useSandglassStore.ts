import { create } from 'zustand';
import { normalizeSnapshot, sandglassRepository } from '../data/repository';
import { createSeedSnapshot, DEFAULT_SETTINGS } from '../data/seed';
import {
  buildElasticStatusBarText,
  computeTodayStats,
} from '../domain/telemetry';
import type {
  ActiveTimerState,
  AppSettings,
  DailyReview,
  Deliverable,
  DeliverableStatus,
  FocusMode,
  FocusSession,
  Habit,
  LocalResource,
  Milestone,
  NavView,
  NoteItem,
  NoteTemplate,
  Project,
  ProjectLink,
  ProjectStatus,
  SandglassSnapshot,
  SoundMode,
  StatusBarConfig,
  Task,
  TaskBoardStatus,
} from '../domain/types';
import { desktopBridge } from '../platform/desktop';
import { shiftIso, todayIso } from '../utils/date';
import { soundEngine } from '../utils/soundEngine';

export const uid = (prefix = 'id'): string =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? `${prefix}-${crypto.randomUUID().slice(0, 8)}`
    : `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

const DELIVERABLE_CYCLE: DeliverableStatus[] = [
  'not_started',
  'in_progress',
  'review',
  'delivered',
  'rework',
];

interface SandglassStore {
  phase: 'loading' | 'ready' | 'error';
  error: string | null;

  projects: Project[];
  tasks: Task[];
  focusSessions: FocusSession[];
  habits: Habit[];
  dailyReviews: DailyReview[];
  notes: NoteItem[];
  settings: AppSettings;

  // UI & navigation
  view: NavView;
  hyperfocusOpen: boolean;
  cmdkOpen: boolean;
  selectedProjectId: string | null;
  taskDialog: {
    open: boolean;
    taskId: string | null;
    defaultProjectId: string | null;
    defaultMilestoneId: string | null;
    defaultDeliverableId: string | null;
    defaultScheduledDate: string | null;
  };
  toast: string | null;
  sandBurstTick: number;

  // Live focus timer
  timer: ActiveTimerState;

  // Lifecycle
  hydrate: () => Promise<void>;
  persist: () => Promise<void>;
  setView: (view: NavView) => void;
  setHyperfocusOpen: (open: boolean) => void;
  setCmdkOpen: (open: boolean) => void;
  setSelectedProjectId: (id: string | null) => void;
  openTaskDialog: (opts?: {
    taskId?: string | null;
    defaultProjectId?: string | null;
    defaultMilestoneId?: string | null;
    defaultDeliverableId?: string | null;
    defaultScheduledDate?: string | null;
  }) => void;
  closeTaskDialog: () => void;
  showToast: (msg: string) => void;

  // Task operations
  addTask: (input: {
    title: string;
    notes?: string;
    projectId?: string | null;
    milestoneId?: string | null;
    deliverableId?: string | null;
    boardStatus?: TaskBoardStatus;
    isFocus?: boolean;
    dueDate?: string | null;
    scheduledDate?: string | null;
    scheduledStart?: string | null;
    scheduledEnd?: string | null;
    estimatedMinutes?: number;
    priority?: Task['priority'];
    recurrence?: Task['recurrence'];
    subtasks?: Task['subtasks'];
  }) => Promise<Task>;
  logQuickWin: (title: string, projectId?: string | null, minutes?: number) => Promise<void>;
  toggleTaskDone: (id: string) => Promise<void>;
  moveTaskBoardStatus: (id: string, boardStatus: TaskBoardStatus) => Promise<void>;
  toggleTaskFocus: (id: string) => Promise<void>;
  deferTask: (id: string, days?: number) => Promise<void>;
  updateTask: (id: string, patch: Partial<Task>) => Promise<void>;
  deleteTask: (id: string) => Promise<void>;
  addSubtask: (taskId: string, title: string) => Promise<void>;
  toggleSubtask: (taskId: string, subtaskId: string) => Promise<void>;
  breakdownTaskQuick: (taskId: string) => Promise<void>;

  // Project, Milestone, Deliverable & Context operations
  addProject: (input: {
    title: string;
    description?: string;
    stakeholder?: string;
    tag?: string;
    color?: string;
    startDate?: string;
    deadline?: string | null;
    resumeNote?: string;
    status?: ProjectStatus;
    template?: 'paper' | 'dev' | 'study' | 'general';
  }) => Promise<Project>;
  updateProject: (id: string, patch: Partial<Project>) => Promise<void>;
  deleteProject: (id: string) => Promise<void>;
  addMilestone: (
    projectId: string,
    title: string,
    date: string,
    startDate?: string,
    summary?: string,
  ) => Promise<void>;
  updateMilestone: (
    projectId: string,
    milestoneId: string,
    patch: Partial<Omit<Milestone, 'id'>>,
  ) => Promise<void>;
  toggleMilestone: (projectId: string, milestoneId: string) => Promise<void>;
  deleteMilestone: (projectId: string, milestoneId: string) => Promise<void>;

  addDeliverable: (
    projectId: string,
    input: {
      title: string;
      milestoneId?: string | null;
      status?: DeliverableStatus;
      targetDate?: string | null;
      outcomeNote?: string;
      linkUrl?: string;
      localPath?: string;
    },
  ) => Promise<void>;
  updateDeliverable: (
    projectId: string,
    deliverableId: string,
    patch: Partial<Omit<Deliverable, 'id'>>,
  ) => Promise<void>;
  cycleDeliverableStatus: (projectId: string, deliverableId: string) => Promise<void>;
  deleteDeliverable: (projectId: string, deliverableId: string) => Promise<void>;

  addProjectLink: (projectId: string, link: Omit<ProjectLink, 'id'>) => Promise<void>;
  removeProjectLink: (projectId: string, linkId: string) => Promise<void>;
  addLocalResource: (projectId: string, res: Omit<LocalResource, 'id'>) => Promise<void>;
  removeLocalResource: (projectId: string, resId: string) => Promise<void>;

  // Focus timer operations
  startFocus: (taskId: string | null, mode?: FocusMode, customMinutes?: number, sprintLabel?: string | null) => void;
  toggleFocusRunning: () => void;
  tickFocus: () => void;
  logDistraction: (reason: string) => void;
  finishFocusSession: (markTaskDone?: boolean) => Promise<void>;
  resetFocusTimer: () => void;

  // Habits
  toggleHabitToday: (habitId: string) => Promise<void>;
  addHabit: (title: string, targetMinutes?: number) => Promise<void>;
  deleteHabit: (habitId: string) => Promise<void>;

  // Daily Review
  upsertDailyReview: (date: string, patch: Partial<Omit<DailyReview, 'date' | 'updatedAt'>>) => Promise<void>;

  // Notes
  addNote: (template: NoteTemplate, projectId?: string | null) => Promise<NoteItem>;
  updateNote: (id: string, patch: Partial<NoteItem>) => Promise<void>;
  deleteNote: (id: string) => Promise<void>;

  // Settings & Data
  updateSettings: (patch: Partial<AppSettings>) => Promise<void>;
  updateStatusBar: (patch: Partial<StatusBarConfig>) => Promise<void>;
  setSoundMode: (mode: SoundMode) => Promise<void>;
  importSnapshot: (data: unknown) => Promise<{ ok: boolean; error?: string }>;
  resetDemoData: () => Promise<void>;
  clearAllData: () => Promise<void>;
  syncTrayAndBadge: () => void;
}

let toastTimer: number | undefined;

function extractSnapshot(s: SandglassStore): SandglassSnapshot {
  return {
    projects: s.projects,
    tasks: s.tasks,
    focusSessions: s.focusSessions,
    habits: s.habits,
    dailyReviews: s.dailyReviews,
    notes: s.notes,
    settings: s.settings,
  };
}

function nextRecurrenceDate(baseIso: string, rule: Task['recurrence']): string | null {
  if (rule === 'daily') return shiftIso(baseIso, 1);
  if (rule === 'weekly') return shiftIso(baseIso, 7);
  if (rule === 'monthly') return shiftIso(baseIso, 30);
  return null;
}

export const useSandglassStore = create<SandglassStore>((set, get) => ({
  phase: 'loading',
  error: null,

  projects: [],
  tasks: [],
  focusSessions: [],
  habits: [],
  dailyReviews: [],
  notes: [],
  settings: DEFAULT_SETTINGS,

  view: 'today',
  hyperfocusOpen: false,
  cmdkOpen: false,
  selectedProjectId: null,
  taskDialog: {
    open: false,
    taskId: null,
    defaultProjectId: null,
    defaultMilestoneId: null,
    defaultDeliverableId: null,
    defaultScheduledDate: null,
  },
  toast: null,
  sandBurstTick: 0,

  timer: {
    running: false,
    mode: 'pomodoro',
    taskId: null,
    startedAt: null,
    targetSeconds: 25 * 60,
    elapsedSeconds: 0,
    distractions: 0,
    distractionReasons: [],
    sprintLabel: null,
  },

  hydrate: async () => {
    try {
      const snap = await sandglassRepository.load();
      const firstFocusTask =
        snap.tasks.find((t) => !t.done && t.isFocus) ?? snap.tasks.find((t) => !t.done) ?? null;
      const defaultProjId = snap.projects.find((p) => p.status === 'active')?.id ?? snap.projects[0]?.id ?? null;
      set((state) => ({
        phase: 'ready',
        error: null,
        projects: snap.projects,
        tasks: snap.tasks,
        focusSessions: snap.focusSessions,
        habits: snap.habits,
        dailyReviews: snap.dailyReviews,
        notes: snap.notes,
        settings: snap.settings,
        selectedProjectId: state.selectedProjectId ?? defaultProjId,
        timer: {
          ...state.timer,
          taskId: state.timer.taskId ?? firstFocusTask?.id ?? null,
          targetSeconds: snap.settings.pomodoroMinutes * 60,
        },
      }));
      get().syncTrayAndBadge();
    } catch (err) {
      set({ phase: 'error', error: err instanceof Error ? err.message : String(err) });
    }
  },

  persist: async () => {
    const snap = extractSnapshot(get());
    await sandglassRepository.save(snap);
    get().syncTrayAndBadge();
    void desktopBridge.emitStateSync();
  },

  setView: (view) => set({ view }),
  setHyperfocusOpen: (open) => set({ hyperfocusOpen: open }),
  setCmdkOpen: (open) => set({ cmdkOpen: open }),
  setSelectedProjectId: (id) => set({ selectedProjectId: id }),
  openTaskDialog: (opts) =>
    set({
      taskDialog: {
        open: true,
        taskId: opts?.taskId ?? null,
        defaultProjectId: opts?.defaultProjectId ?? null,
        defaultMilestoneId: opts?.defaultMilestoneId ?? null,
        defaultDeliverableId: opts?.defaultDeliverableId ?? null,
        defaultScheduledDate: opts?.defaultScheduledDate ?? null,
      },
    }),
  closeTaskDialog: () =>
    set({
      taskDialog: {
        open: false,
        taskId: null,
        defaultProjectId: null,
        defaultMilestoneId: null,
        defaultDeliverableId: null,
        defaultScheduledDate: null,
      },
    }),

  showToast: (msg) => {
    if (toastTimer) window.clearTimeout(toastTimer);
    set({ toast: msg });
    toastTimer = window.setTimeout(() => set({ toast: null }), 2600);
  },

  addTask: async (input) => {
    const now = Date.now();
    const boardStatus: TaskBoardStatus = input.boardStatus ?? (input.isFocus ? 'doing' : 'todo');
    const done = boardStatus === 'done';
    const task: Task = {
      id: uid('task'),
      title: input.title.trim(),
      notes: input.notes?.trim() ?? '',
      projectId: input.projectId ?? null,
      milestoneId: input.milestoneId ?? null,
      deliverableId: input.deliverableId ?? null,
      boardStatus,
      done,
      isFocus: input.isFocus ?? true,
      priority: input.priority ?? 'medium',
      dueDate: input.dueDate !== undefined ? input.dueDate : todayIso(),
      scheduledDate: input.scheduledDate ?? null,
      scheduledStart: input.scheduledStart ?? null,
      scheduledEnd: input.scheduledEnd ?? null,
      estimatedMinutes: input.estimatedMinutes ?? 30,
      actualMinutes: 0,
      deferCount: 0,
      subtasks: input.subtasks ?? [],
      recurrence: input.recurrence ?? 'none',
      isQuickWin: false,
      completedAt: done ? now : null,
      createdAt: now,
      updatedAt: now,
    };
    set((s) => ({ tasks: [task, ...s.tasks] }));
    await get().persist();
    return task;
  },

  logQuickWin: async (title, projectId = null, minutes = 20) => {
    const trimmed = title.trim();
    if (!trimmed) return;
    const now = Date.now();
    const today = todayIso();
    const proj = projectId ? get().projects.find((p) => p.id === projectId) : null;
    const activeMs = proj?.milestones.find((m) => !m.done)?.id ?? null;

    const task: Task = {
      id: uid('win'),
      title: trimmed,
      notes: '',
      projectId,
      milestoneId: activeMs,
      deliverableId: null,
      boardStatus: 'done',
      done: true,
      isFocus: false,
      priority: 'medium',
      dueDate: today,
      scheduledDate: null,
      scheduledStart: null,
      scheduledEnd: null,
      estimatedMinutes: minutes,
      actualMinutes: minutes,
      deferCount: 0,
      subtasks: [],
      recurrence: 'none',
      isQuickWin: true,
      completedAt: now,
      createdAt: now,
      updatedAt: now,
    };
    const session: FocusSession = {
      id: uid('fs'),
      taskId: task.id,
      projectId,
      taskTitle: trimmed,
      mode: 'stopwatch',
      durationMinutes: minutes,
      distractions: 0,
      distractionReasons: [],
      startedAt: now - minutes * 60_000,
      endedAt: now,
    };
    set((s) => ({
      tasks: [task, ...s.tasks],
      focusSessions: [session, ...s.focusSessions],
      sandBurstTick: s.sandBurstTick + 1,
    }));
    await get().persist();
    get().showToast('已记录临时产出并计入今日统计');
  },

  toggleTaskDone: async (id) => {
    const target = get().tasks.find((t) => t.id === id);
    if (!target) return;
    const now = Date.now();
    const nextDone = !target.done;
    const spawned: Task[] = [];

    if (nextDone && target.recurrence !== 'none') {
      const nextDue = nextRecurrenceDate(target.dueDate ?? todayIso(), target.recurrence);
      if (nextDue) {
        spawned.push({
          ...target,
          id: uid('task'),
          boardStatus: 'todo',
          done: false,
          completedAt: null,
          dueDate: nextDue,
          deferCount: 0,
          subtasks: target.subtasks.map((st) => ({ ...st, done: false })),
          createdAt: now,
          updatedAt: now,
        });
      }
    }

    set((s) => ({
      tasks: [
        ...spawned,
        ...s.tasks.map((t) =>
          t.id === id
            ? {
                ...t,
                done: nextDone,
                boardStatus: (nextDone ? 'done' : 'doing') as TaskBoardStatus,
                completedAt: nextDone ? now : null,
                updatedAt: now,
              }
            : t,
        ),
      ],
      sandBurstTick: nextDone ? s.sandBurstTick + 1 : s.sandBurstTick,
    }));
    await get().persist();
    if (nextDone) {
      get().showToast('已完成，已记录到项目与今日统计');
    }
  },

  moveTaskBoardStatus: async (id, boardStatus) => {
    const target = get().tasks.find((t) => t.id === id);
    if (!target || target.boardStatus === boardStatus) return;
    const now = Date.now();
    const nextDone = boardStatus === 'done';
    set((s) => ({
      tasks: s.tasks.map((t) =>
        t.id === id
          ? {
              ...t,
              boardStatus,
              done: nextDone,
              completedAt: nextDone ? t.completedAt ?? now : null,
              updatedAt: now,
            }
          : t,
      ),
      sandBurstTick: nextDone && !target.done ? s.sandBurstTick + 1 : s.sandBurstTick,
    }));
    await get().persist();
  },

  toggleTaskFocus: async (id) => {
    set((s) => ({
      tasks: s.tasks.map((t) =>
        t.id === id ? { ...t, isFocus: !t.isFocus, updatedAt: Date.now() } : t,
      ),
    }));
    await get().persist();
  },

  deferTask: async (id, days = 1) => {
    const target = get().tasks.find((t) => t.id === id);
    if (!target) return;
    const nextDue = shiftIso(todayIso(), days);
    const nextCount = target.deferCount + 1;
    set((s) => ({
      tasks: s.tasks.map((t) =>
        t.id === id
          ? {
              ...t,
              dueDate: nextDue,
              deferCount: nextCount,
              updatedAt: Date.now(),
            }
          : t,
      ),
    }));
    await get().persist();
    get().showToast(
      nextCount >= 3 ? `已顺延（累计 ${nextCount} 次，建议拆分子步骤）` : '已顺延到明天',
    );
  },

  updateTask: async (id, patch) => {
    const now = Date.now();
    set((s) => ({
      tasks: s.tasks.map((t) => {
        if (t.id !== id) return t;
        const merged = { ...t, ...patch, updatedAt: now };
        if (patch.boardStatus !== undefined) {
          merged.done = patch.boardStatus === 'done';
          merged.completedAt = merged.done ? merged.completedAt ?? now : null;
        } else if (patch.done !== undefined) {
          merged.boardStatus = patch.done ? 'done' : t.boardStatus === 'done' ? 'doing' : t.boardStatus;
          merged.completedAt = patch.done ? merged.completedAt ?? now : null;
        }
        return merged;
      }),
    }));
    await get().persist();
  },

  deleteTask: async (id) => {
    set((s) => ({ tasks: s.tasks.filter((t) => t.id !== id) }));
    await get().persist();
  },

  addSubtask: async (taskId, title) => {
    const trimmed = title.trim();
    if (!trimmed) return;
    set((s) => ({
      tasks: s.tasks.map((t) =>
        t.id === taskId
          ? {
              ...t,
              subtasks: [...t.subtasks, { id: uid('sub'), title: trimmed, done: false }],
              updatedAt: Date.now(),
            }
          : t,
      ),
    }));
    await get().persist();
  },

  toggleSubtask: async (taskId, subtaskId) => {
    set((s) => ({
      tasks: s.tasks.map((t) =>
        t.id === taskId
          ? {
              ...t,
              subtasks: t.subtasks.map((st) =>
                st.id === subtaskId ? { ...st, done: !st.done } : st,
              ),
              updatedAt: Date.now(),
            }
          : t,
      ),
    }));
    await get().persist();
  },

  breakdownTaskQuick: async (taskId) => {
    const target = get().tasks.find((t) => t.id === taskId);
    if (!target) return;
    const starters = [
      { id: uid('sub'), title: '10 分钟启动：打开相关目录并列出要点', done: false },
      { id: uid('sub'), title: '完成主体实现或最小可验证产出', done: false },
      { id: uid('sub'), title: '核验结果并同步阶段状态', done: false },
    ];
    set((s) => ({
      tasks: s.tasks.map((t) =>
        t.id === taskId
          ? { ...t, subtasks: [...t.subtasks, ...starters], isFocus: true, updatedAt: Date.now() }
          : t,
      ),
    }));
    await get().persist();
    get().showToast('已拆分为 3 个子步骤');
  },

  addProject: async (input) => {
    const now = Date.now();
    const today = todayIso();
    const startDate = input.startDate || today;
    const templateMilestones: Record<string, Array<{ title: string; startOffset: number; endOffset: number }>> = {
      paper: [
        { title: '阶段一：文献精读与基线复现', startOffset: 0, endOffset: 7 },
        { title: '阶段二：核心方法与消融实验', startOffset: 8, endOffset: 18 },
        { title: '阶段三：论文定稿与图表精修', startOffset: 19, endOffset: 28 },
      ],
      dev: [
        { title: '阶段一：需求规格与架构原型', startOffset: 0, endOffset: 5 },
        { title: '阶段二：核心模块开发与联调', startOffset: 6, endOffset: 14 },
        { title: '阶段三：验收测试与部署上线', startOffset: 15, endOffset: 21 },
      ],
      study: [
        { title: '阶段一：核心资料通读与笔记', startOffset: 0, endOffset: 7 },
        { title: '阶段二：代码复现与总结归档', startOffset: 8, endOffset: 16 },
      ],
      general: [{ title: '阶段一：核心目标落地与复盘', startOffset: 0, endOffset: 14 }],
    };

    const msDefs = templateMilestones[input.template ?? 'general'] ?? [];
    const proj: Project = {
      id: uid('proj'),
      title: input.title.trim(),
      description: input.description?.trim() ?? '',
      stakeholder: input.stakeholder?.trim() ?? '',
      tag: input.tag?.trim() || '通用',
      color: input.color ?? '#2563EB',
      status: input.status ?? 'active',
      startDate,
      deadline: input.deadline ?? null,
      resumeNote: input.resumeNote?.trim() ?? '',
      links: [],
      localPaths: [],
      deliverables: [],
      milestones: msDefs.map((m) => ({
        id: uid('ms'),
        title: m.title,
        startDate: shiftIso(startDate, m.startOffset),
        date: shiftIso(startDate, m.endOffset),
        done: false,
        summary: '',
      })),
      createdAt: now,
      updatedAt: now,
    };
    set((s) => ({ projects: [proj, ...s.projects], selectedProjectId: proj.id }));
    await get().persist();
    get().showToast(`已创建项目「${proj.title}」`);
    return proj;
  },

  updateProject: async (id, patch) => {
    set((s) => ({
      projects: s.projects.map((p) => (p.id === id ? { ...p, ...patch, updatedAt: Date.now() } : p)),
    }));
    await get().persist();
  },

  deleteProject: async (id) => {
    set((s) => {
      const remaining = s.projects.filter((p) => p.id !== id);
      return {
        projects: remaining,
        tasks: s.tasks.map((t) =>
          t.projectId === id ? { ...t, projectId: null, milestoneId: null, deliverableId: null } : t,
        ),
        selectedProjectId: s.selectedProjectId === id ? (remaining[0]?.id ?? null) : s.selectedProjectId,
      };
    });
    await get().persist();
  },

  addMilestone: async (projectId, title, date, startDate, summary = '') => {
    const trimmed = title.trim();
    if (!trimmed) return;
    const msStart = startDate || shiftIso(date, -7);
    set((s) => ({
      projects: s.projects.map((p) =>
        p.id === projectId
          ? {
              ...p,
              milestones: [
                ...p.milestones,
                { id: uid('ms'), title: trimmed, startDate: msStart, date, done: false, summary },
              ],
              updatedAt: Date.now(),
            }
          : p,
      ),
    }));
    await get().persist();
  },

  updateMilestone: async (projectId, milestoneId, patch) => {
    set((s) => ({
      projects: s.projects.map((p) =>
        p.id === projectId
          ? {
              ...p,
              milestones: p.milestones.map((m) => (m.id === milestoneId ? { ...m, ...patch } : m)),
              updatedAt: Date.now(),
            }
          : p,
      ),
    }));
    await get().persist();
  },

  toggleMilestone: async (projectId, milestoneId) => {
    set((s) => ({
      projects: s.projects.map((p) =>
        p.id === projectId
          ? {
              ...p,
              milestones: p.milestones.map((m) =>
                m.id === milestoneId ? { ...m, done: !m.done } : m,
              ),
              updatedAt: Date.now(),
            }
          : p,
      ),
    }));
    await get().persist();
  },

  deleteMilestone: async (projectId, milestoneId) => {
    set((s) => ({
      projects: s.projects.map((p) =>
        p.id === projectId
          ? {
              ...p,
              milestones: p.milestones.filter((m) => m.id !== milestoneId),
              deliverables: p.deliverables.map((d) =>
                d.milestoneId === milestoneId ? { ...d, milestoneId: null } : d,
              ),
              updatedAt: Date.now(),
            }
          : p,
      ),
      tasks: s.tasks.map((t) => (t.milestoneId === milestoneId ? { ...t, milestoneId: null } : t)),
    }));
    await get().persist();
  },

  addDeliverable: async (projectId, input) => {
    const trimmed = input.title.trim();
    if (!trimmed) return;
    const now = Date.now();
    const item: Deliverable = {
      id: uid('del'),
      milestoneId: input.milestoneId ?? null,
      title: trimmed,
      status: input.status ?? 'not_started',
      targetDate: input.targetDate ?? null,
      outcomeNote: input.outcomeNote?.trim() ?? '',
      linkUrl: input.linkUrl?.trim() ?? '',
      localPath: input.localPath?.trim() ?? '',
      updatedAt: now,
    };
    set((s) => ({
      projects: s.projects.map((p) =>
        p.id === projectId
          ? { ...p, deliverables: [...p.deliverables, item], updatedAt: now }
          : p,
      ),
    }));
    await get().persist();
    get().showToast(`已添加交付物「${trimmed}」`);
  },

  updateDeliverable: async (projectId, deliverableId, patch) => {
    const now = Date.now();
    set((s) => ({
      projects: s.projects.map((p) =>
        p.id === projectId
          ? {
              ...p,
              deliverables: p.deliverables.map((d) =>
                d.id === deliverableId ? { ...d, ...patch, updatedAt: now } : d,
              ),
              updatedAt: now,
            }
          : p,
      ),
    }));
    await get().persist();
  },

  cycleDeliverableStatus: async (projectId, deliverableId) => {
    const proj = get().projects.find((p) => p.id === projectId);
    const del = proj?.deliverables.find((d) => d.id === deliverableId);
    if (!del) return;
    const nextIdx = (DELIVERABLE_CYCLE.indexOf(del.status) + 1) % DELIVERABLE_CYCLE.length;
    await get().updateDeliverable(projectId, deliverableId, { status: DELIVERABLE_CYCLE[nextIdx] });
  },

  deleteDeliverable: async (projectId, deliverableId) => {
    set((s) => ({
      projects: s.projects.map((p) =>
        p.id === projectId
          ? {
              ...p,
              deliverables: p.deliverables.filter((d) => d.id !== deliverableId),
              updatedAt: Date.now(),
            }
          : p,
      ),
      tasks: s.tasks.map((t) =>
        t.deliverableId === deliverableId ? { ...t, deliverableId: null } : t,
      ),
    }));
    await get().persist();
  },

  addProjectLink: async (projectId, link) => {
    if (!link.url.trim()) return;
    const item: ProjectLink = {
      id: uid('lnk'),
      label: link.label.trim() || link.url.trim(),
      url: link.url.trim(),
      kind: link.kind,
    };
    set((s) => ({
      projects: s.projects.map((p) =>
        p.id === projectId ? { ...p, links: [...p.links, item], updatedAt: Date.now() } : p,
      ),
    }));
    await get().persist();
    get().showToast('已添加外部链接');
  },

  removeProjectLink: async (projectId, linkId) => {
    set((s) => ({
      projects: s.projects.map((p) =>
        p.id === projectId
          ? { ...p, links: p.links.filter((l) => l.id !== linkId), updatedAt: Date.now() }
          : p,
      ),
    }));
    await get().persist();
  },

  addLocalResource: async (projectId, res) => {
    if (!res.path.trim()) return;
    const item: LocalResource = {
      id: uid('lp'),
      label: res.label.trim() || res.path.split('/').pop() || '本地目录',
      path: res.path.trim(),
      kind: res.kind,
    };
    set((s) => ({
      projects: s.projects.map((p) =>
        p.id === projectId
          ? { ...p, localPaths: [...p.localPaths, item], updatedAt: Date.now() }
          : p,
      ),
    }));
    await get().persist();
    get().showToast('已绑定本地路径');
  },

  removeLocalResource: async (projectId, resId) => {
    set((s) => ({
      projects: s.projects.map((p) =>
        p.id === projectId
          ? { ...p, localPaths: p.localPaths.filter((l) => l.id !== resId), updatedAt: Date.now() }
          : p,
      ),
    }));
    await get().persist();
  },

  startFocus: (taskId, mode = 'pomodoro', customMinutes, sprintLabel = null) => {
    const mins = customMinutes ?? get().settings.pomodoroMinutes;
    set({
      timer: {
        running: true,
        mode,
        taskId,
        startedAt: Date.now(),
        targetSeconds: Math.max(60, mins * 60),
        elapsedSeconds: 0,
        distractions: 0,
        distractionReasons: [],
        sprintLabel,
      },
    });
    if (get().settings.soundMode !== 'off') {
      soundEngine.setMode(get().settings.soundMode);
    }
    get().syncTrayAndBadge();
  },

  toggleFocusRunning: () => {
    set((s) => {
      const nextRunning = !s.timer.running;
      if (!nextRunning) soundEngine.stop();
      else if (s.settings.soundMode !== 'off') soundEngine.setMode(s.settings.soundMode);
      return {
        timer: {
          ...s.timer,
          running: nextRunning,
          startedAt: s.timer.startedAt ?? Date.now(),
        },
      };
    });
    get().syncTrayAndBadge();
  },

  tickFocus: () => {
    const { timer } = get();
    if (!timer.running) return;
    const nextElapsed = timer.elapsedSeconds + 1;

    if (timer.mode !== 'stopwatch' && nextElapsed >= timer.targetSeconds) {
      set({ timer: { ...timer, elapsedSeconds: timer.targetSeconds, running: false } });
      void get().finishFocusSession(false);
      void desktopBridge.sendNotification('Sandglass 专注已完成', '本轮专注时长已记入对应项目统计。');
      return;
    }

    set({ timer: { ...timer, elapsedSeconds: nextElapsed } });
    get().syncTrayAndBadge();
  },

  logDistraction: (reason) => {
    set((s) => ({
      timer: {
        ...s.timer,
        distractions: s.timer.distractions + 1,
        distractionReasons: [...s.timer.distractionReasons, reason],
      },
    }));
    get().showToast(`已记录分心：${reason}`);
  },

  finishFocusSession: async (markTaskDone = false) => {
    const { timer, tasks, settings } = get();
    const durationMinutes = Math.max(1, Math.round(timer.elapsedSeconds / 60));
    const task = timer.taskId ? tasks.find((t) => t.id === timer.taskId) ?? null : null;
    const now = Date.now();

    soundEngine.stop();

    const session: FocusSession = {
      id: uid('fs'),
      taskId: task?.id ?? null,
      projectId: task?.projectId ?? null,
      taskTitle: task?.title ?? '自由专注',
      mode: timer.mode,
      durationMinutes,
      distractions: timer.distractions,
      distractionReasons: timer.distractionReasons,
      startedAt: timer.startedAt ?? now - durationMinutes * 60_000,
      endedAt: now,
    };

    set((s) => ({
      focusSessions: [session, ...s.focusSessions],
      tasks: task
        ? s.tasks.map((t) =>
            t.id === task.id
              ? {
                  ...t,
                  actualMinutes: t.actualMinutes + durationMinutes,
                  done: markTaskDone ? true : t.done,
                  boardStatus: markTaskDone ? 'done' : t.boardStatus,
                  completedAt: markTaskDone ? now : t.completedAt,
                  updatedAt: now,
                }
              : t,
          )
        : s.tasks,
      sandBurstTick: s.sandBurstTick + 1,
      timer: {
        running: false,
        mode: 'pomodoro',
        taskId: timer.taskId,
        startedAt: null,
        targetSeconds: settings.pomodoroMinutes * 60,
        elapsedSeconds: 0,
        distractions: 0,
        distractionReasons: [],
        sprintLabel: null,
      },
    }));
    await get().persist();
    get().showToast(`已记录本轮专注 ${durationMinutes} 分钟`);
  },

  resetFocusTimer: () => {
    soundEngine.stop();
    const mins = get().settings.pomodoroMinutes;
    set((s) => ({
      timer: {
        ...s.timer,
        running: false,
        startedAt: null,
        targetSeconds: mins * 60,
        elapsedSeconds: 0,
        distractions: 0,
        distractionReasons: [],
        sprintLabel: null,
      },
    }));
    get().syncTrayAndBadge();
  },

  toggleHabitToday: async (habitId) => {
    const today = todayIso();
    set((s) => ({
      habits: s.habits.map((h) => {
        if (h.id !== habitId) return h;
        const exists = h.completions.includes(today);
        return {
          ...h,
          completions: exists
            ? h.completions.filter((d) => d !== today)
            : [...h.completions, today],
        };
      }),
    }));
    await get().persist();
  },

  addHabit: async (title, targetMinutes = 20) => {
    const trimmed = title.trim();
    if (!trimmed) return;
    set((s) => ({
      habits: [
        ...s.habits,
        { id: uid('hab'), title: trimmed, targetMinutes, completions: [], createdAt: Date.now() },
      ],
    }));
    await get().persist();
  },

  deleteHabit: async (habitId) => {
    set((s) => ({ habits: s.habits.filter((h) => h.id !== habitId) }));
    await get().persist();
  },

  upsertDailyReview: async (date, patch) => {
    const now = Date.now();
    set((s) => {
      const existing = s.dailyReviews.find((r) => r.date === date);
      if (existing) {
        return {
          dailyReviews: s.dailyReviews.map((r) =>
            r.date === date ? { ...r, ...patch, updatedAt: now } : r,
          ),
        };
      }
      return {
        dailyReviews: [
          {
            date,
            winNote: patch.winNote ?? '',
            blockerNote: patch.blockerNote ?? '',
            nextStepNote: patch.nextStepNote ?? '',
            mood: patch.mood ?? 4,
            updatedAt: now,
          },
          ...s.dailyReviews,
        ],
      };
    });
    await get().persist();
  },

  addNote: async (template, projectId = null) => {
    const now = Date.now();
    const templates: Record<NoteTemplate, { title: string; content: string }> = {
      quick: { title: '未命名随手记', content: '' },
      meeting: {
        title: `会议纪要 · ${todayIso()}`,
        content: '## 议题\n- \n\n## 关键结论\n- \n\n## 下一步行动\n- [ ] ',
      },
      experiment: {
        title: `实验记录 · ${todayIso()}`,
        content: '## 实验设置\n- 数据集：\n- 硬件：\n\n## 关键指标\n| 方案 | 指标 | 耗时 |\n| --- | --- | --- |\n| 基线 | | |\n\n## 结论\n',
      },
      literature: {
        title: '新文献摘录',
        content: '### 核心贡献\n- \n\n### 方法与启发\n- \n\n### 局限与思考\n- ',
      },
    };
    const preset = templates[template];
    const note: NoteItem = {
      id: uid('note'),
      title: preset.title,
      content: preset.content,
      projectId,
      template,
      literature:
        template === 'literature'
          ? { authors: '', year: new Date().getFullYear(), doi: '', url: '', readingStatus: 'unread' }
          : null,
      createdAt: now,
      updatedAt: now,
    };
    set((s) => ({ notes: [note, ...s.notes] }));
    await get().persist();
    return note;
  },

  updateNote: async (id, patch) => {
    set((s) => ({
      notes: s.notes.map((n) => (n.id === id ? { ...n, ...patch, updatedAt: Date.now() } : n)),
    }));
    await get().persist();
  },

  deleteNote: async (id) => {
    set((s) => ({ notes: s.notes.filter((n) => n.id !== id) }));
    await get().persist();
  },

  updateSettings: async (patch) => {
    set((s) => ({ settings: { ...s.settings, ...patch } }));
    await get().persist();
  },

  updateStatusBar: async (patch) => {
    set((s) => ({
      settings: {
        ...s.settings,
        statusBar: { ...s.settings.statusBar, ...patch },
      },
    }));
    await get().persist();
  },

  setSoundMode: async (mode) => {
    set((s) => ({ settings: { ...s.settings, soundMode: mode } }));
    soundEngine.setMode(mode);
    await get().persist();
  },

  importSnapshot: async (data) => {
    if (!data || typeof data !== 'object') {
      return { ok: false, error: '文件内容不是合法的 JSON 对象' };
    }
    const raw = data as Partial<SandglassSnapshot>;
    if (!Array.isArray(raw.projects) || !Array.isArray(raw.tasks)) {
      return { ok: false, error: '缺少 projects 或 tasks 字段' };
    }
    const normalized = normalizeSnapshot({
      projects: raw.projects,
      tasks: raw.tasks,
      focusSessions: Array.isArray(raw.focusSessions) ? raw.focusSessions : [],
      habits: Array.isArray(raw.habits) ? raw.habits : [],
      dailyReviews: Array.isArray(raw.dailyReviews) ? raw.dailyReviews : [],
      notes: Array.isArray(raw.notes) ? raw.notes : [],
      settings: { ...DEFAULT_SETTINGS, ...(raw.settings ?? {}) },
    });
    set({
      ...normalized,
      selectedProjectId: normalized.projects[0]?.id ?? null,
    });
    await get().persist();
    return { ok: true };
  },

  resetDemoData: async () => {
    const seed = createSeedSnapshot();
    set({
      ...seed,
      selectedProjectId: seed.projects[0]?.id ?? null,
    });
    await get().persist();
    get().showToast('已重置为多项目演示数据');
  },

  clearAllData: async () => {
    set({
      projects: [],
      tasks: [],
      focusSessions: [],
      habits: [],
      dailyReviews: [],
      notes: [],
      selectedProjectId: null,
    });
    await get().persist();
    get().showToast('已清空本地数据');
  },

  syncTrayAndBadge: () => {
    const { settings, timer, tasks, projects, focusSessions } = get();
    const todayStats = computeTodayStats(tasks, projects, focusSessions, settings.dailyGoalHours);
    const title = buildElasticStatusBarText(settings, timer, todayStats, projects, tasks);
    void desktopBridge.setTrayTitle(title);
    const remainingFocus = tasks.filter((t) => !t.done && t.isFocus).length;
    void desktopBridge.setBadgeCount(remainingFocus);
  },
}));
