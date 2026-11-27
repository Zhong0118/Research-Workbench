import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { normalizeSnapshot, sandglassRepository, SnapshotCorruptError } from '../data/repository';
import { createSeedSnapshot } from '../data/seed';
import { timerElapsedSeconds, timerIsActive, timerService } from '../platform/timerService';
import { applyTaskPatch, nextRecurrenceDate, useSandglassStore } from '../store/useSandglassStore';
import { shiftMonthIso } from '../utils/date';
import type { Task } from '../domain/types';

const baseTask = (over: Partial<Task> = {}): Task => ({
  id: 't1',
  title: '周报',
  notes: '',
  projectId: null,
  milestoneId: null,
  deliverableId: null,
  boardStatus: 'doing',
  done: false,
  isFocus: false,
  priority: 'medium',
  dueDate: '2026-11-27',
  scheduledDate: null,
  scheduledStart: null,
  scheduledEnd: null,
  estimatedMinutes: 30,
  actualMinutes: 0,
  deferCount: 0,
  subtasks: [],
  recurrence: 'weekly',
  isQuickWin: false,
  completedAt: null,
  createdAt: 0,
  updatedAt: 0,
  ...over,
});

describe('recurrence & unified task completion', () => {
  it('monthly recurrence follows calendar months and clamps month end', () => {
    expect(shiftMonthIso('2026-01-31', 1)).toBe('2026-02-28');
    expect(shiftMonthIso('2028-01-31', 1)).toBe('2028-02-29');
    expect(nextRecurrenceDate('2026-03-15', 'monthly', '2026-03-01')).toBe('2026-04-15');
  });

  it('long-overdue recurring tasks jump past today instead of spawning past dates', () => {
    expect(nextRecurrenceDate('2026-01-05', 'weekly', '2026-11-27')).toBe('2026-11-30');
  });

  it('spawns the next occurrence on every path that completes a task, exactly once', () => {
    const viaBoard = applyTaskPatch([baseTask()], 't1', { boardStatus: 'done' }, 1000);
    expect(viaBoard.newlyDone).toBe(true);
    expect(viaBoard.tasks).toHaveLength(2);
    const spawned = viaBoard.tasks.find((t) => t.id !== 't1')!;
    expect(spawned.done).toBe(false);
    expect(spawned.boardStatus).toBe('todo');

    const viaDone = applyTaskPatch([baseTask()], 't1', { done: true }, 1000);
    expect(viaDone.tasks).toHaveLength(2);

    // 已完成的任务再次被 patch 为完成，不会重复生成
    const again = applyTaskPatch(viaDone.tasks, 't1', { boardStatus: 'done' }, 2000);
    expect(again.newlyDone).toBe(false);
    expect(again.tasks).toHaveLength(2);
  });

  it('keeps done / boardStatus / completedAt consistent when reopening', () => {
    const done = applyTaskPatch([baseTask({ recurrence: 'none' })], 't1', { done: true }, 1000).tasks;
    const reopened = applyTaskPatch(done, 't1', { done: false }, 2000).tasks[0];
    expect(reopened.boardStatus).toBe('doing');
    expect(reopened.completedAt).toBeNull();
  });
});

describe('snapshot normalization & safe loading', () => {
  beforeEach(() => window.localStorage.clear());

  it('migrates removed sprint mode and drops legacy habits', () => {
    const seed = createSeedSnapshot();
    const legacy = {
      ...seed,
      habits: [{ id: 'h' }],
      focusSessions: [{ ...seed.focusSessions[0], mode: 'sprint' }],
      settings: { ...seed.settings, soundMode: 'rain', preferredSound: undefined },
    } as unknown as Parameters<typeof normalizeSnapshot>[0];
    const out = normalizeSnapshot(legacy);
    expect('habits' in out).toBe(false);
    expect(out.focusSessions[0].mode).toBe('pomodoro');
    expect(out.settings.preferredSound).toBe('rain');
  });

  it('never overwrites unreadable data with demo data', async () => {
    window.localStorage.setItem('sandglass.snapshot.v3', '{broken json');
    await expect(sandglassRepository.load()).rejects.toBeInstanceOf(SnapshotCorruptError);
    expect(window.localStorage.getItem('sandglass.snapshot.v3')).toBe('{broken json');
    const backups = Object.keys(window.localStorage).filter((k) => k.includes('corrupt'));
    expect(backups).toHaveLength(1);
  });
});

describe('timer service (browser memory backend)', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('derives elapsed time from the wall clock and survives pause', async () => {
    const svc = timerService();
    await svc.reset();
    vi.setSystemTime(new Date(2026, 10, 27, 9, 0, 0));
    const { state } = await svc.start('t1', 'stopwatch', 25 * 60);
    vi.setSystemTime(new Date(2026, 10, 27, 9, 10, 0));
    expect(timerElapsedSeconds(state)).toBe(600);
    const paused = await svc.toggle();
    vi.setSystemTime(new Date(2026, 10, 27, 11, 0, 0));
    expect(timerElapsedSeconds(paused)).toBe(600);
    expect(timerIsActive(paused)).toBe(true);
    await svc.reset();
  });

  it('starting a new round hands back the previous one instead of discarding it', async () => {
    const svc = timerService();
    await svc.reset();
    vi.setSystemTime(new Date(2026, 10, 27, 9, 0, 0));
    await svc.start('t1', 'stopwatch', 25 * 60);
    vi.setSystemTime(new Date(2026, 10, 27, 9, 30, 0));
    const res = await svc.start('t2', 'stopwatch', 25 * 60);
    expect(res.previous?.taskId).toBe('t1');
    expect(res.previous?.elapsedSeconds).toBe(1800);
    expect(res.state.taskId).toBe('t2');
    await svc.reset();
  });
});

describe('store focus recording', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('does not write a fake 1-minute session when finishing under a minute', async () => {
    const seed = createSeedSnapshot();
    useSandglassStore.setState({ ...seed, phase: 'ready' });
    await timerService().reset();
    const before = useSandglassStore.getState().focusSessions.length;
    vi.setSystemTime(new Date(2026, 10, 27, 9, 0, 0));
    await useSandglassStore.getState().startFocus(seed.tasks[0].id, 'pomodoro');
    vi.setSystemTime(new Date(2026, 10, 27, 9, 0, 20));
    await useSandglassStore.getState().finishFocusSession(false);
    expect(useSandglassStore.getState().focusSessions.length).toBe(before);

    await useSandglassStore.getState().startFocus(seed.tasks[0].id, 'pomodoro');
    vi.setSystemTime(new Date(2026, 10, 27, 9, 12, 0));
    await useSandglassStore.getState().finishFocusSession(false);
    const sessions = useSandglassStore.getState().focusSessions;
    expect(sessions.length).toBe(before + 1);
    expect(sessions[0].durationMinutes).toBe(12);
  });
});

describe('first run & data reset', () => {
  it('existing snapshots without the flag are treated as onboarded (never offered a wipe)', () => {
    const raw = JSON.parse(JSON.stringify(createSeedSnapshot()));
    delete raw.settings.onboarded;
    expect(normalizeSnapshot(raw).settings.onboarded).toBe(true);
    const seed = createSeedSnapshot();
    expect(normalizeSnapshot(JSON.parse(JSON.stringify(seed))).settings.onboarded).toBe(false);
  });

  it('importing an old backup does not reopen onboarding', async () => {
    const raw = JSON.parse(JSON.stringify(createSeedSnapshot()));
    delete raw.settings.onboarded;
    useSandglassStore.setState({ phase: 'ready' });
    expect((await useSandglassStore.getState().importSnapshot(raw)).ok).toBe(true);
    expect(useSandglassStore.getState().settings.onboarded).toBe(true);
  });

  it('starting fresh clears data but keeps the chosen theme', async () => {
    const seed = createSeedSnapshot();
    useSandglassStore.setState({ ...seed, phase: 'ready', settings: { ...seed.settings, motif: 'tide', onboarded: false } });
    await useSandglassStore.getState().completeOnboarding({ startFresh: true });
    const s = useSandglassStore.getState();
    expect(s.projects).toHaveLength(0);
    expect(s.tasks).toHaveLength(0);
    expect(s.settings.motif).toBe('tide');
    expect(s.settings.onboarded).toBe(true);
  });

  it('restoring demo data does not overwrite personal settings', async () => {
    const seed = createSeedSnapshot();
    useSandglassStore.setState({
      ...seed,
      projects: [],
      phase: 'ready',
      settings: { ...seed.settings, motif: 'meridian', pomodoroMinutes: 50, onboarded: true },
    });
    const pending = useSandglassStore.getState().resetDemoData();
    useSandglassStore.getState().resolveConfirm(true);
    expect(await pending).toBe(true);
    const s = useSandglassStore.getState();
    expect(s.projects.length).toBeGreaterThan(0);
    expect(s.settings.motif).toBe('meridian');
    expect(s.settings.pomodoroMinutes).toBe(50);
    expect(s.settings.onboarded).toBe(true);
  });
});
