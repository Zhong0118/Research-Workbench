import { create } from 'zustand';
import { normalizeSnapshot, sandglassRepository } from '../data/repository';
import { createSeedSnapshot, DEFAULT_SETTINGS } from '../data/seed';
import { buildStatusBarContext, computeTodayStats } from '../domain/telemetry';
import type {
  AppSettings,
  CompletedFocus,
  DailyReview,
  Deliverable,
  DeliverableStatus,
  FocusMode,
  FocusSession,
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
  TimerSnapshot,
} from '../domain/types';
import { currentWindowLabel, desktopBridge } from '../platform/desktop';
import { IDLE_TIMER, timerIsActive, timerService } from '../platform/timerService';
import { shiftIso, shiftMonthIso, todayIso } from '../utils/date';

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
  dailyReviews: DailyReview[];
  notes: NoteItem[];
  settings: AppSettings;

  // UI & navigation
  view: NavView;
  hyperfocusOpen: boolean;
  cmdkOpen: boolean;
  selectedProjectId: string | null;
  /** 从首页 / 时间轴跳转到项目工作台时要带过去的阶段筛选 */
  pendingMilestoneFilter: string | null;
  /** 从 ⌘K 打开某篇笔记 */
  pendingNoteId: string | null;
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
  /** 只在「点击完成一件事」时 +1：驱动完成彩带（专注到点自动结束不算） */
  celebrateTick: number;
  confirmDialog: ConfirmOptions | null;

  // 计时器镜像（唯一事实源在 Rust / timerService）
  timer: TimerSnapshot;

  // Lifecycle
  hydrate: () => Promise<void>;
  /** 防抖保存（立即返回）；失败时弹出提示 */
  persist: () => Promise<void>;
  /** 立即落盘（导入、重置、窗口隐藏前） */
  flushPersist: () => Promise<void>;
  initTimer: () => Promise<() => void>;
  requestConfirm: (opts: ConfirmOptions) => Promise<boolean>;
  resolveConfirm: (ok: boolean) => void;
  setView: (view: NavView) => void;
  setHyperfocusOpen: (open: boolean) => void;
  setCmdkOpen: (open: boolean) => void;
  setSelectedProjectId: (id: string | null) => void;
  openProject: (projectId: string, milestoneId?: string | null) => void;
  consumeMilestoneFilter: () => void;
  openNote: (noteId: string) => void;
  consumePendingNote: () => void;
  setHomeMode: (mode: 'calm' | 'detail') => void;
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
  deleteTask: (id: string) => Promise<boolean>;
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
  /** 拖拽排序：把 activeId 移到 overId 的位置（项目标签、甘特图、首页轨道共用这一顺序） */
  moveProject: (activeId: string, overId: string) => Promise<void>;
  deleteProject: (id: string) => Promise<boolean>;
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
  deleteMilestone: (projectId: string, milestoneId: string) => Promise<boolean>;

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
  deleteDeliverable: (projectId: string, deliverableId: string) => Promise<boolean>;

  addProjectLink: (projectId: string, link: Omit<ProjectLink, 'id'>) => Promise<void>;
  removeProjectLink: (projectId: string, linkId: string) => Promise<void>;
  addLocalResource: (projectId: string, res: Omit<LocalResource, 'id'>) => Promise<void>;
  removeLocalResource: (projectId: string, resId: string) => Promise<void>;

  // Focus timer operations
  /** 开始新一轮；若上一轮已开始，会先保存它（绝不静默丢弃） */
  startFocus: (taskId: string | null, mode?: FocusMode, customMinutes?: number) => Promise<void>;
  toggleFocusRunning: () => Promise<void>;
  /** 仅在空闲时切换模式，不会自动开始计时 */
  setTimerMode: (mode: FocusMode) => Promise<void>;
  setPomodoroMinutes: (minutes: number) => Promise<void>;
  /** 设为专注目标：空闲时只切换目标；进行中会保存当前一轮并为新目标开始计时 */
  setFocusTarget: (taskId: string) => Promise<void>;
  logDistraction: (reason: string) => Promise<void>;
  finishFocusSession: (markTaskDone?: boolean) => Promise<void>;
  resetFocusTimer: () => Promise<void>;

  // Daily Review
  upsertDailyReview: (date: string, patch: Partial<Omit<DailyReview, 'date' | 'updatedAt'>>) => Promise<void>;

  // Notes
  addNote: (template: NoteTemplate, projectId?: string | null) => Promise<NoteItem>;
  updateNote: (id: string, patch: Partial<NoteItem>) => Promise<void>;
  deleteNote: (id: string) => Promise<boolean>;

  // Settings & Data
  updateSettings: (patch: Partial<AppSettings>) => Promise<void>;
  updateStatusBar: (patch: Partial<StatusBarConfig>) => Promise<void>;
  setSoundMode: (mode: SoundMode) => Promise<void>;
  /** 白噪音开关：打开时恢复用户上次选的音色 */
  toggleSound: () => Promise<void>;
  importSnapshot: (data: unknown) => Promise<{ ok: boolean; error?: string }>;
  resetDemoData: () => Promise<boolean>;
  /** 首次启动引导结束：保存主题选择，可选择清空示例数据从空白开始 */
  completeOnboarding: (opts: { startFresh: boolean }) => Promise<void>;
  clearAllData: () => Promise<boolean>;
  syncTrayAndBadge: () => void;
}

export interface ConfirmOptions {
  title: string;
  message?: string;
  confirmLabel?: string;
  danger?: boolean;
}

let toastTimer: number | undefined;
let confirmResolver: ((ok: boolean) => void) | null = null;

// ---- 防抖持久化 ----
const SAVE_DEBOUNCE_MS = 400;
let saveTimer: number | undefined;
let saveDirty = false;
let saveChain: Promise<void> = Promise.resolve();

/** 本窗口是否有尚未落盘的修改（此时忽略其他窗口的同步，避免旧快照回写） */
export function hasPendingSave(): boolean {
  return saveDirty;
}

function extractSnapshot(s: SandglassStore): SandglassSnapshot {
  return {
    projects: s.projects,
    tasks: s.tasks,
    focusSessions: s.focusSessions,
    dailyReviews: s.dailyReviews,
    notes: s.notes,
    settings: s.settings,
  };
}

function step(baseIso: string, rule: Task['recurrence']): string | null {
  if (rule === 'daily') return shiftIso(baseIso, 1);
  if (rule === 'weekly') return shiftIso(baseIso, 7);
  if (rule === 'monthly') return shiftMonthIso(baseIso, 1);
  return null;
}

/** 下一次重复日期：从原截止日按规则推进，直到落在今天之后（逾期很久的任务不会生成一串过去日期） */
export function nextRecurrenceDate(baseIso: string, rule: Task['recurrence'], today = todayIso()): string | null {
  let next = step(baseIso, rule);
  let guard = 0;
  while (next && next <= today && guard < 400) {
    next = step(next, rule);
    guard += 1;
  }
  return next;
}

/**
 * 任务状态变更的唯一入口：统一处理 done / boardStatus / completedAt，
 * 并在「首次进入完成」时生成重复任务的下一次。勾选、拖拽、弹窗、专注结束都走这里。
 */
export function applyTaskPatch(
  tasks: Task[],
  id: string,
  patch: Partial<Task>,
  now = Date.now(),
): { tasks: Task[]; newlyDone: boolean } {
  const target = tasks.find((t) => t.id === id);
  if (!target) return { tasks, newlyDone: false };
  const merged: Task = { ...target, ...patch, updatedAt: now };
  if (patch.boardStatus !== undefined) {
    merged.done = patch.boardStatus === 'done';
  } else if (patch.done !== undefined) {
    merged.boardStatus = patch.done ? 'done' : target.boardStatus === 'done' ? 'doing' : target.boardStatus;
  }
  merged.completedAt = merged.done ? target.completedAt ?? now : null;
  const newlyDone = merged.done && !target.done;

  const spawned: Task[] = [];
  if (newlyDone && merged.recurrence !== 'none') {
    const nextDue = nextRecurrenceDate(target.dueDate ?? todayIso(), merged.recurrence);
    if (nextDue) {
      spawned.push({
        ...merged,
        id: uid('task'),
        boardStatus: 'todo',
        done: false,
        completedAt: null,
        dueDate: nextDue,
        actualMinutes: 0,
        deferCount: 0,
        subtasks: merged.subtasks.map((st) => ({ ...st, done: false })),
        createdAt: now,
        updatedAt: now,
      });
    }
  }
  return {
    tasks: [...spawned, ...tasks.map((t) => (t.id === id ? merged : t))],
    newlyDone,
  };
}

function defaultFocusTaskId(tasks: Task[]): string | null {
  return (tasks.find((t) => !t.done && t.isFocus) ?? tasks.find((t) => !t.done))?.id ?? null;
}

export const useSandglassStore = create<SandglassStore>((set, get) => ({
  phase: 'loading',
  error: null,

  projects: [],
  tasks: [],
  focusSessions: [],
  dailyReviews: [],
  notes: [],
  settings: DEFAULT_SETTINGS,

  view: 'today',
  hyperfocusOpen: false,
  cmdkOpen: false,
  selectedProjectId: null,
  pendingMilestoneFilter: null,
  pendingNoteId: null,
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
  celebrateTick: 0,
  confirmDialog: null,

  timer: IDLE_TIMER,

  hydrate: async () => {
    try {
      const snap = await sandglassRepository.load();
      const defaultProjId = snap.projects.find((p) => p.status === 'active')?.id ?? snap.projects[0]?.id ?? null;
      set((state) => ({
        phase: 'ready',
        error: null,
        projects: snap.projects,
        tasks: snap.tasks,
        focusSessions: snap.focusSessions,
        dailyReviews: snap.dailyReviews,
        notes: snap.notes,
        settings: snap.settings,
        selectedProjectId:
          state.selectedProjectId && snap.projects.some((p) => p.id === state.selectedProjectId)
            ? state.selectedProjectId
            : defaultProjId,
      }));
      get().syncTrayAndBadge();
    } catch (err) {
      set({ phase: 'error', error: err instanceof Error ? err.message : String(err) });
    }
  },

  persist: () => {
    saveDirty = true;
    if (saveTimer) window.clearTimeout(saveTimer);
    saveTimer = window.setTimeout(() => void get().flushPersist(), SAVE_DEBOUNCE_MS);
    return Promise.resolve();
  },

  flushPersist: () => {
    if (saveTimer) {
      window.clearTimeout(saveTimer);
      saveTimer = undefined;
    }
    if (!saveDirty) return saveChain;
    saveDirty = false;
    saveChain = saveChain.then(async () => {
      try {
        await sandglassRepository.save(extractSnapshot(get()));
        void desktopBridge.emitStateSync(currentWindowLabel());
      } catch (err) {
        saveDirty = true;
        get().showToast(`保存失败：${err instanceof Error ? err.message : String(err)}`);
      }
      get().syncTrayAndBadge();
    });
    return saveChain;
  },

  initTimer: async () => {
    const svc = timerService();
    const apply = (t: TimerSnapshot) => {
      if (t.revision >= get().timer.revision) {
        set({ timer: t });
        get().syncTrayAndBadge();
      }
    };
    apply(await svc.get());
    const offChange = await svc.onChange(apply);
    const offComplete = await svc.onComplete(async () => {
      // 只有第一个取走的窗口会拿到记录，避免主窗口与 Popover 重复写入
      const done = await svc.takeCompletion();
      if (done) recordFocus(done, '本轮专注完成');
    });
    return () => {
      offChange();
      offComplete();
    };
  },

  requestConfirm: (opts) => {
    confirmResolver?.(false);
    set({ confirmDialog: opts });
    return new Promise<boolean>((resolve) => {
      confirmResolver = resolve;
    });
  },

  resolveConfirm: (ok) => {
    confirmResolver?.(ok);
    confirmResolver = null;
    set({ confirmDialog: null });
  },

  setView: (view) => set({ view }),
  setHyperfocusOpen: (open) => set({ hyperfocusOpen: open }),
  setCmdkOpen: (open) => set({ cmdkOpen: open }),
  setSelectedProjectId: (id) => set({ selectedProjectId: id }),
  openProject: (projectId, milestoneId = null) =>
    set({ selectedProjectId: projectId, pendingMilestoneFilter: milestoneId, view: 'projects' }),
  consumeMilestoneFilter: () => set({ pendingMilestoneFilter: null }),
  openNote: (noteId) => set({ pendingNoteId: noteId, view: 'notes' }),
  consumePendingNote: () => set({ pendingNoteId: null }),
  setHomeMode: (mode) => {
    if (get().settings.homeMode === mode) return;
    set((s) => ({ settings: { ...s.settings, homeMode: mode } }));
    void get().persist();
  },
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
      // 默认不进入「今日焦点」、不设截止日，避免今日 x/y 的分母随所有新任务膨胀
      isFocus: input.isFocus ?? false,
      priority: input.priority ?? 'medium',
      dueDate: input.dueDate !== undefined ? input.dueDate : null,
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
      celebrateTick: s.celebrateTick + 1,
    }));
    await get().persist();
    get().showToast('已记录计划外产出并计入今日统计');
  },

  toggleTaskDone: async (id) => {
    const target = get().tasks.find((t) => t.id === id);
    if (!target) return;
    const { tasks, newlyDone } = applyTaskPatch(get().tasks, id, { done: !target.done });
    set((s) => ({ tasks, sandBurstTick: newlyDone ? s.sandBurstTick + 1 : s.sandBurstTick,
      celebrateTick: newlyDone ? s.celebrateTick + 1 : s.celebrateTick }));
    await get().persist();
    if (newlyDone) get().showToast('已完成，已记录到项目与今日统计');
  },

  moveTaskBoardStatus: async (id, boardStatus) => {
    const target = get().tasks.find((t) => t.id === id);
    if (!target || target.boardStatus === boardStatus) return;
    const { tasks, newlyDone } = applyTaskPatch(get().tasks, id, { boardStatus });
    set((s) => ({ tasks, sandBurstTick: newlyDone ? s.sandBurstTick + 1 : s.sandBurstTick,
      celebrateTick: newlyDone ? s.celebrateTick + 1 : s.celebrateTick }));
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
    const { tasks, newlyDone } = applyTaskPatch(get().tasks, id, patch);
    set((s) => ({ tasks, sandBurstTick: newlyDone ? s.sandBurstTick + 1 : s.sandBurstTick,
      celebrateTick: newlyDone ? s.celebrateTick + 1 : s.celebrateTick }));
    await get().persist();
  },

  deleteTask: async (id) => {
    const target = get().tasks.find((t) => t.id === id);
    if (!target) return false;
    const ok = await get().requestConfirm({
      title: `删除任务「${target.title}」？`,
      message: '子步骤会一并删除；已记录的专注时长保留在统计中。',
      confirmLabel: '删除',
      danger: true,
    });
    if (!ok) return false;
    const { timer } = get();
    if (timer.taskId === id) {
      // 先结算正在计时的这一轮（此时任务还在，记录能带上标题），再解除计时器引用
      if (timerIsActive(timer)) await get().finishFocusSession(false);
      const t = await timerService().configure(null, get().timer.mode, get().timer.targetSeconds).catch(() => null);
      if (t) set({ timer: t });
    }
    set((s) => ({ tasks: s.tasks.filter((t) => t.id !== id) }));
    await get().persist();
    return true;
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
      color: input.color ?? 'var(--proj-1)',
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

  moveProject: async (activeId, overId) => {
    const list = [...get().projects];
    const from = list.findIndex((p) => p.id === activeId);
    const to = list.findIndex((p) => p.id === overId);
    if (from < 0 || to < 0 || from === to) return;
    const [moved] = list.splice(from, 1);
    list.splice(to, 0, moved);
    set({ projects: list });
    await get().persist();
  },

  deleteProject: async (id) => {
    const proj = get().projects.find((p) => p.id === id);
    if (!proj) return false;
    const ok = await get().requestConfirm({
      title: `删除项目「${proj.title}」？`,
      message: '阶段、交付物、本地路径与链接会一并删除；关联任务保留为「无项目」状态。此操作无法撤销。',
      confirmLabel: '删除项目',
      danger: true,
    });
    if (!ok) return false;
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
    return true;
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
    const ms = get().projects.find((p) => p.id === projectId)?.milestones.find((m) => m.id === milestoneId);
    if (!ms) return false;
    const ok = await get().requestConfirm({
      title: `删除阶段「${ms.title}」？`,
      message: '阶段总结会一并删除；该阶段下的任务与交付物保留，但不再归属任何阶段。',
      confirmLabel: '删除阶段',
      danger: true,
    });
    if (!ok) return false;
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
    return true;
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
    const del = get().projects.find((p) => p.id === projectId)?.deliverables.find((d) => d.id === deliverableId);
    if (!del) return false;
    const ok = await get().requestConfirm({
      title: `删除交付物「${del.title}」？`,
      message: '验收状态与成果说明会一并删除；关联任务保留。',
      confirmLabel: '删除',
      danger: true,
    });
    if (!ok) return false;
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
    return true;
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

  startFocus: async (taskId, mode, customMinutes) => {
    const { settings, timer } = get();
    const minutes = customMinutes ?? settings.pomodoroMinutes;
    const res = await timerService().start(taskId, mode ?? timer.mode, minutes * 60);
    set({ timer: res.state });
    get().syncTrayAndBadge();
    if (res.previous) recordFocus(res.previous, '已保存上一轮');
  },

  toggleFocusRunning: async () => {
    const { timer, tasks } = get();
    if (!timerIsActive(timer)) {
      await get().startFocus(timer.taskId ?? defaultFocusTaskId(tasks), timer.mode);
      return;
    }
    set({ timer: await timerService().toggle() });
    get().syncTrayAndBadge();
  },

  setPomodoroMinutes: async (minutes) => {
    const clamped = Math.max(5, Math.min(120, Math.round(minutes)));
    set((s) => ({ settings: { ...s.settings, pomodoroMinutes: clamped } }));
    void get().persist();
    // 空闲时立刻同步到计时器，让首页显示的倒计时跟着变
    const { timer } = get();
    if (!timerIsActive(timer) && timer.mode === 'pomodoro') {
      set({ timer: await timerService().configure(timer.taskId, 'pomodoro', clamped * 60) });
    }
  },

  setTimerMode: async (mode) => {
    const { timer, settings } = get();
    if (timer.mode === mode) return;
    if (timerIsActive(timer)) {
      get().showToast('本轮专注进行中，结束后再切换模式');
      return;
    }
    set({ timer: await timerService().configure(timer.taskId, mode, settings.pomodoroMinutes * 60) });
  },

  setFocusTarget: async (taskId) => {
    const { timer, settings } = get();
    if (timer.taskId === taskId) return;
    if (timerIsActive(timer)) {
      await get().startFocus(taskId, timer.mode);
      return;
    }
    set({ timer: await timerService().configure(taskId, timer.mode, settings.pomodoroMinutes * 60) });
    get().syncTrayAndBadge();
  },

  logDistraction: async (reason) => {
    set({ timer: await timerService().logDistraction(reason) });
    get().showToast(`已记录分心：${reason}`);
  },

  finishFocusSession: async (markTaskDone = false) => {
    const taskId = get().timer.taskId;
    const done = await timerService().finish();
    set({ timer: await timerService().get() });
    const recorded = done ? recordFocus(done, '已记录本轮专注', !markTaskDone) : false;
    if (markTaskDone && taskId) {
      const target = get().tasks.find((t) => t.id === taskId);
      if (target && !target.done) {
        const { tasks, newlyDone } = applyTaskPatch(get().tasks, taskId, { done: true });
        set((s) => ({ tasks, sandBurstTick: newlyDone ? s.sandBurstTick + 1 : s.sandBurstTick,
      celebrateTick: newlyDone ? s.celebrateTick + 1 : s.celebrateTick }));
        await get().persist();
        get().showToast(recorded ? `任务已完成，本轮 ${Math.round((done?.elapsedSeconds ?? 0) / 60)} 分钟已计入` : '任务已完成');
      }
    }
    get().syncTrayAndBadge();
  },

  resetFocusTimer: async () => {
    set({ timer: await timerService().reset() });
    get().syncTrayAndBadge();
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
    const note = get().notes.find((n) => n.id === id);
    if (!note) return false;
    const ok = await get().requestConfirm({
      title: `删除笔记「${note.title || '未命名'}」？`,
      message: '此操作无法撤销。',
      confirmLabel: '删除',
      danger: true,
    });
    if (!ok) return false;
    set((s) => ({ notes: s.notes.filter((n) => n.id !== id) }));
    await get().persist();
    return true;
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

  // 实际播放由主窗口根据「计时中 + soundMode」统一驱动（见 App.tsx），这里只改设置
  setSoundMode: async (mode) => {
    set((s) => ({
      settings: {
        ...s.settings,
        soundMode: mode,
        preferredSound: mode === 'off' ? s.settings.preferredSound : mode,
      },
    }));
    await get().persist();
  },

  toggleSound: async () => {
    const { soundMode, preferredSound } = get().settings;
    await get().setSoundMode(soundMode === 'off' ? preferredSound : 'off');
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
      dailyReviews: Array.isArray(raw.dailyReviews) ? raw.dailyReviews : [],
      notes: Array.isArray(raw.notes) ? raw.notes : [],
      settings: { ...(raw.settings ?? {}), onboarded: true },
    });
    set({
      ...normalized,
      selectedProjectId: normalized.projects[0]?.id ?? null,
    });
    await get().persist();
    await get().flushPersist();
    return { ok: true };
  },

  resetDemoData: async () => {
    const ok = await get().requestConfirm({
      title: '用演示数据替换当前全部数据？',
      message: '现有项目、任务、专注记录、笔记与复盘都会被覆盖。建议先在上方「导出备份」。',
      confirmLabel: '替换为演示数据',
      danger: true,
    });
    if (!ok) return false;
    const seed = createSeedSnapshot();
    // 只替换数据，保留用户自己的主题、状态栏与专注设置
    set({
      ...seed,
      settings: { ...get().settings, statusBar: { ...get().settings.statusBar, pinnedDdlProjectId: null } },
      selectedProjectId: seed.projects[0]?.id ?? null,
    });
    await get().persist();
    await get().flushPersist();
    get().showToast('已重置为多项目演示数据');
    return true;
  },

  completeOnboarding: async ({ startFresh }) => {
    set((s) => ({
      settings: {
        ...s.settings,
        onboarded: true,
        statusBar: startFresh ? { ...s.settings.statusBar, pinnedDdlProjectId: null } : s.settings.statusBar,
      },
      ...(startFresh
        ? { projects: [], tasks: [], focusSessions: [], dailyReviews: [], notes: [], selectedProjectId: null }
        : {}),
    }));
    await get().persist();
    await get().flushPersist();
    get().syncTrayAndBadge();
  },

  clearAllData: async () => {
    const ok = await get().requestConfirm({
      title: '清空全部本地数据？',
      message: '所有项目、任务、专注记录、笔记与复盘将被永久删除，设置保留。此操作无法撤销。',
      confirmLabel: '永久清空',
      danger: true,
    });
    if (!ok) return false;
    set({
      projects: [],
      tasks: [],
      focusSessions: [],
      dailyReviews: [],
      notes: [],
      selectedProjectId: null,
    });
    await get().persist();
    await get().flushPersist();
    get().showToast('已清空本地数据');
    return true;
  },

  syncTrayAndBadge: () => {
    const { settings, timer, tasks, projects, focusSessions } = get();
    const todayStats = computeTodayStats(tasks, projects, focusSessions, settings.dailyGoalHours);
    void timerService()
      .setTrayContext(buildStatusBarContext(settings, timer, todayStats, projects, tasks))
      .catch(() => {});
    const remainingFocus = tasks.filter((t) => !t.done && t.isFocus).length;
    void desktopBridge.setBadgeCount(remainingFocus);
  },
}));

/**
 * 把一轮结束的专注写入记录。不足 1 分钟不计入（避免 0 秒结束写出虚假的 1 分钟）。
 * 返回是否真正写入。
 */
function recordFocus(done: CompletedFocus, verb: string, announce = true): boolean {
  const store = useSandglassStore;
  if (done.elapsedSeconds < 60) {
    if (announce) store.getState().showToast('本轮不足 1 分钟，未计入统计');
    return false;
  }
  const minutes = Math.round(done.elapsedSeconds / 60);
  const task = done.taskId ? store.getState().tasks.find((t) => t.id === done.taskId) ?? null : null;
  const session: FocusSession = {
    id: uid('fs'),
    taskId: task?.id ?? null,
    projectId: task?.projectId ?? null,
    taskTitle: task?.title ?? '自由专注',
    mode: done.mode,
    durationMinutes: minutes,
    distractions: done.distractions,
    distractionReasons: done.distractionReasons,
    startedAt: done.startedAt,
    endedAt: done.endedAt,
  };
  store.setState((s) => ({
    focusSessions: [session, ...s.focusSessions],
    tasks: task
      ? s.tasks.map((t) =>
          t.id === task.id ? { ...t, actualMinutes: t.actualMinutes + minutes, updatedAt: Date.now() } : t,
        )
      : s.tasks,
    sandBurstTick: s.sandBurstTick + 1,
  }));
  void store.getState().persist();
  if (announce) store.getState().showToast(`${verb} ${minutes} 分钟`);
  return true;
}
