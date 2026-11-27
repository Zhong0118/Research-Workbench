import { invoke } from '@tauri-apps/api/core';
import type { AppSettings, FocusSession, Milestone, Project, SandglassSnapshot, Task } from '../domain/types';
import { shiftIso, todayIso } from '../utils/date';
import { createSeedSnapshot, DEFAULT_SETTINGS } from './seed';
import { normalizeProjectColor } from '../domain/projectColors';
import { SANDGLASS_SCHEMA_V1 } from './schema';

const BROWSER_STORAGE_KEY = 'sandglass.snapshot.v3';

export function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

function normalizeMilestone(m: Partial<Milestone>): Milestone {
  const endDate = m.date || todayIso();
  return {
    id: m.id || `ms-${Math.random().toString(36).slice(2, 8)}`,
    title: m.title || '未命名阶段',
    startDate: m.startDate || shiftIso(endDate, -7),
    date: endDate,
    done: Boolean(m.done),
    summary: m.summary ?? '',
  };
}

function normalizeProject(p: Partial<Project>): Project {
  const milestones = Array.isArray(p.milestones) ? p.milestones.map(normalizeMilestone) : [];
  const earliestStart = milestones[0]?.startDate ?? shiftIso(todayIso(), -7);
  return {
    id: p.id || `proj-${Math.random().toString(36).slice(2, 8)}`,
    title: p.title || '未命名项目',
    description: p.description ?? '',
    stakeholder: p.stakeholder ?? '',
    tag: p.tag || '通用',
    color: normalizeProjectColor(p.color),
    status: p.status || 'active',
    startDate: p.startDate || earliestStart,
    deadline: p.deadline ?? null,
    resumeNote: p.resumeNote ?? '',
    links: Array.isArray(p.links) ? p.links : [],
    localPaths: Array.isArray(p.localPaths) ? p.localPaths : [],
    deliverables: Array.isArray(p.deliverables) ? p.deliverables : [],
    milestones,
    createdAt: p.createdAt ?? Date.now(),
    updatedAt: p.updatedAt ?? Date.now(),
  };
}

function normalizeTask(t: Partial<Task>): Task {
  const done = Boolean(t.done);
  return {
    id: t.id || `task-${Math.random().toString(36).slice(2, 8)}`,
    title: t.title || '未命名任务',
    notes: t.notes ?? '',
    projectId: t.projectId ?? null,
    milestoneId: t.milestoneId ?? null,
    deliverableId: t.deliverableId ?? null,
    boardStatus: t.boardStatus ?? (done ? 'done' : t.isFocus ? 'doing' : 'todo'),
    done,
    isFocus: Boolean(t.isFocus),
    priority: t.priority ?? 'medium',
    dueDate: t.dueDate ?? null,
    scheduledDate: t.scheduledDate ?? null,
    scheduledStart: t.scheduledStart ?? null,
    scheduledEnd: t.scheduledEnd ?? null,
    estimatedMinutes: t.estimatedMinutes ?? 30,
    actualMinutes: t.actualMinutes ?? 0,
    deferCount: t.deferCount ?? 0,
    subtasks: Array.isArray(t.subtasks) ? t.subtasks : [],
    recurrence: t.recurrence ?? 'none',
    isQuickWin: Boolean(t.isQuickWin),
    completedAt: t.completedAt ?? null,
    createdAt: t.createdAt ?? Date.now(),
    updatedAt: t.updatedAt ?? Date.now(),
  };
}

function normalizeSession(s: Partial<FocusSession>): FocusSession {
  return {
    id: s.id || `fs-${Math.random().toString(36).slice(2, 8)}`,
    taskId: s.taskId ?? null,
    projectId: s.projectId ?? null,
    taskTitle: s.taskTitle ?? '自由专注',
    // v2 早期存在的 'sprint' 模式已移除，统一并入番茄
    mode: s.mode === 'stopwatch' ? 'stopwatch' : 'pomodoro',
    durationMinutes: s.durationMinutes ?? 0,
    distractions: s.distractions ?? 0,
    distractionReasons: Array.isArray(s.distractionReasons) ? s.distractionReasons : [],
    startedAt: s.startedAt ?? Date.now(),
    endedAt: s.endedAt ?? Date.now(),
  };
}

type RawSnapshot = Partial<Omit<SandglassSnapshot, 'settings'>> & {
  settings?: Partial<AppSettings>;
};

export function normalizeSnapshot(snapshot: RawSnapshot): SandglassSnapshot {
  const rawSettings: Partial<AppSettings> = snapshot.settings ?? {};
  const preferredSound =
    rawSettings.preferredSound ??
    (rawSettings.soundMode && rawSettings.soundMode !== 'off' ? rawSettings.soundMode : DEFAULT_SETTINGS.preferredSound);
  // 显式列出字段：旧版本遗留的 habits 等字段不会被继续带进快照
  return {
    projects: Array.isArray(snapshot.projects) ? snapshot.projects.map(normalizeProject) : [],
    tasks: Array.isArray(snapshot.tasks) ? snapshot.tasks.map(normalizeTask) : [],
    focusSessions: Array.isArray(snapshot.focusSessions) ? snapshot.focusSessions.map(normalizeSession) : [],
    dailyReviews: Array.isArray(snapshot.dailyReviews) ? snapshot.dailyReviews : [],
    notes: Array.isArray(snapshot.notes) ? snapshot.notes : [],
    settings: {
      ...DEFAULT_SETTINGS,
      ...rawSettings,
      preferredSound,
      // 已存在的快照没有该字段 = 旧版本老用户，不能再弹首启引导（其中「从空白开始」会清数据）
      onboarded: rawSettings.onboarded ?? true,
      statusBar: {
        ...DEFAULT_SETTINGS.statusBar,
        ...(rawSettings.statusBar ?? {}),
      },
    },
  };
}

/** 本地数据存在但无法解析：原文已另存备份，绝不能用演示数据覆盖 */
export class SnapshotCorruptError extends Error {
  constructor(public readonly backupKey: string, cause: unknown) {
    super(
      `本地数据无法解析，已原样备份为「${backupKey}」，未做任何覆盖。` +
        `（${cause instanceof Error ? cause.message : String(cause)}）`,
    );
    this.name = 'SnapshotCorruptError';
  }
}

const UPSERT_SQL = `INSERT INTO sandglass_kv (key, value, updated_at)
  VALUES (?, ?, ?)
  ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`;

class SandglassRepository {
  private sqliteInitialized = false;

  private async ensureSqlite(): Promise<void> {
    if (this.sqliteInitialized || !isTauriRuntime()) return;
    await invoke('execute_transaction', {
      statements: SANDGLASS_SCHEMA_V1.map((sql) => ({ sql, params: [] })),
    });
    this.sqliteInitialized = true;
  }

  private parseOrBackup(raw: string, backup: (key: string) => Promise<void>): Promise<SandglassSnapshot> {
    try {
      return Promise.resolve(normalizeSnapshot(JSON.parse(raw) as RawSnapshot));
    } catch (err) {
      const backupKey = `snapshot.corrupt.${Date.now()}`;
      return backup(backupKey).then(
        () => {
          throw new SnapshotCorruptError(backupKey, err);
        },
        () => {
          throw new SnapshotCorruptError(`${backupKey}（备份失败，原始数据仍在 snapshot 键中）`, err);
        },
      );
    }
  }

  /**
   * 读取快照。只有在「确认不存在任何快照」时才写入演示数据；
   * 读取或解析失败一律抛错交给界面处理，不回退、不覆盖。
   */
  async load(): Promise<SandglassSnapshot> {
    if (isTauriRuntime()) {
      await this.ensureSqlite();
      const url = await invoke<string>('get_database_url');
      const { default: Database } = await import('@tauri-apps/plugin-sql');
      const db = await Database.load(url);
      const rows = await db.select<Array<{ value: string }>>(
        'SELECT value FROM sandglass_kv WHERE key = ?',
        ['snapshot'],
      );
      if (rows.length > 0 && rows[0].value) {
        return this.parseOrBackup(rows[0].value, (key) =>
          invoke('execute_transaction', {
            statements: [{ sql: UPSERT_SQL, params: [key, rows[0].value, Date.now()] }],
          }),
        );
      }
      const seed = createSeedSnapshot();
      await this.save(seed);
      return seed;
    }

    let raw: string | null = null;
    try {
      raw = window.localStorage.getItem(BROWSER_STORAGE_KEY);
    } catch {
      raw = null;
    }
    if (raw) {
      const value = raw;
      return this.parseOrBackup(value, async (key) => {
        window.localStorage.setItem(`${BROWSER_STORAGE_KEY}.${key}`, value);
      });
    }
    const seed = createSeedSnapshot();
    await this.save(seed);
    return seed;
  }

  /** 保存失败会抛出，由调用方提示用户 */
  async save(snapshot: SandglassSnapshot): Promise<void> {
    const serialized = JSON.stringify(snapshot);
    if (isTauriRuntime()) {
      await this.ensureSqlite();
      await invoke('execute_transaction', {
        statements: [{ sql: UPSERT_SQL, params: ['snapshot', serialized, Date.now()] }],
      });
      return;
    }
    window.localStorage.setItem(BROWSER_STORAGE_KEY, serialized);
  }
}

export const sandglassRepository = new SandglassRepository();
