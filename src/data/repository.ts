import { invoke } from '@tauri-apps/api/core';
import type { Milestone, Project, SandglassSnapshot, Task } from '../domain/types';
import { shiftIso, todayIso } from '../utils/date';
import { createSeedSnapshot, DEFAULT_SETTINGS } from './seed';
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
    color: p.color || '#2563EB',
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

export function normalizeSnapshot(snapshot: SandglassSnapshot): SandglassSnapshot {
  return {
    ...snapshot,
    projects: Array.isArray(snapshot.projects) ? snapshot.projects.map(normalizeProject) : [],
    tasks: Array.isArray(snapshot.tasks) ? snapshot.tasks.map(normalizeTask) : [],
    focusSessions: Array.isArray(snapshot.focusSessions) ? snapshot.focusSessions : [],
    habits: Array.isArray(snapshot.habits) ? snapshot.habits : [],
    dailyReviews: Array.isArray(snapshot.dailyReviews) ? snapshot.dailyReviews : [],
    notes: Array.isArray(snapshot.notes) ? snapshot.notes : [],
    settings: {
      ...DEFAULT_SETTINGS,
      ...snapshot.settings,
      statusBar: {
        ...DEFAULT_SETTINGS.statusBar,
        ...(snapshot.settings?.statusBar ?? {}),
      },
    },
  };
}

class SandglassRepository {
  private sqliteInitialized = false;

  private async ensureSqlite(): Promise<void> {
    if (this.sqliteInitialized || !isTauriRuntime()) return;
    await invoke('execute_transaction', {
      statements: SANDGLASS_SCHEMA_V1.map((sql) => ({ sql, params: [] })),
    });
    this.sqliteInitialized = true;
  }

  async load(): Promise<SandglassSnapshot> {
    if (isTauriRuntime()) {
      try {
        await this.ensureSqlite();
        const url = await invoke<string>('get_database_url');
        const { default: Database } = await import('@tauri-apps/plugin-sql');
        const db = await Database.load(url);
        const rows = await db.select<Array<{ value: string }>>(
          'SELECT value FROM sandglass_kv WHERE key = ?',
          ['snapshot'],
        );
        if (rows.length > 0 && rows[0].value) {
          return normalizeSnapshot(JSON.parse(rows[0].value) as SandglassSnapshot);
        }
        const seed = createSeedSnapshot();
        await this.save(seed);
        return seed;
      } catch (err) {
        console.error('[Sandglass] SQLite load failed, falling back to localStorage:', err);
      }
    }

    try {
      const raw = window.localStorage.getItem(BROWSER_STORAGE_KEY);
      if (raw) {
        return normalizeSnapshot(JSON.parse(raw) as SandglassSnapshot);
      }
    } catch {
      // ignore storage errors
    }

    const seed = createSeedSnapshot();
    await this.save(seed);
    return seed;
  }

  async save(snapshot: SandglassSnapshot): Promise<void> {
    const serialized = JSON.stringify(snapshot);

    if (isTauriRuntime()) {
      await this.ensureSqlite();
      await invoke('execute_transaction', {
        statements: [
          {
            sql: `INSERT INTO sandglass_kv (key, value, updated_at)
                  VALUES (?, ?, ?)
                  ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
            params: ['snapshot', serialized, Date.now()],
          },
        ],
      });
      return;
    }

    try {
      window.localStorage.setItem(BROWSER_STORAGE_KEY, serialized);
    } catch {
      // ignore browser quota errors
    }
  }
}

export const sandglassRepository = new SandglassRepository();
