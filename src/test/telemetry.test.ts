import { MOTIFS } from '../domain/motifs';
import { describe, expect, it } from 'vitest';
import { createSeedSnapshot } from '../data/seed';
import {
  buildElasticStatusBarText,
  computeDailyTrend,
  computeDeepFlowDistribution,
  computeHeatmap90,
  computePolarClock,
  computeProcrastinationTraps,
  computeProjectDailyPulse,
  computeProjectHealth,
  computeTodayStats,
  computeWeeklyTelemetry,
} from '../domain/telemetry';
import { shiftIso, todayIso } from '../utils/date';

describe('Sandglass telemetry & elastic status bar', () => {
  const now = new Date(2026, 10, 26, 13, 42, 0);
  const seed = createSeedSnapshot(now);

  it('computes today stats, project strata, and grade accurately', () => {
    const stats = computeTodayStats(seed.tasks, seed.projects, seed.focusSessions, 5, now);
    expect(stats.doneCount).toBe(3);
    expect(stats.totalCount).toBeGreaterThanOrEqual(6);
    expect(stats.focusMinutes).toBe(152);
    expect(stats.strata.length).toBeGreaterThan(0);
    expect(['S', 'A', 'B', 'C']).toContain(stats.grade);
  });

  it('computes weekly telemetry, streak, and distraction reasons', () => {
    const weekly = computeWeeklyTelemetry(seed.tasks, seed.focusSessions, now);
    expect(weekly.thisWeekMinutes).toBeGreaterThan(0);
    expect(weekly.streakDays).toBeGreaterThan(0);
    expect(weekly.distractionsThisWeek).toBeGreaterThan(0);
    expect(weekly.topDistractionReason.length).toBeGreaterThan(0);
  });

  it('computes 24h polar clock, 14-day trend, deep flow ratio, and 90-day heatmap', () => {
    const polar = computePolarClock(seed.focusSessions);
    expect(polar.buckets).toHaveLength(24);
    expect(polar.peakWindowLabel).toContain('–');

    const trend = computeDailyTrend(seed.tasks, seed.focusSessions, 14, now);
    expect(trend).toHaveLength(14);

    const deep = computeDeepFlowDistribution(seed.focusSessions);
    expect(deep.deepCount).toBeGreaterThan(0);
    expect(deep.longestSessionMinutes).toBeGreaterThanOrEqual(52);

    const heat = computeHeatmap90(seed.tasks, seed.focusSessions, 90, now);
    expect(heat).toHaveLength(90);
  });

  it('identifies stagnant projects, daily project pulse, and procrastination traps (deferCount >= 3)', () => {
    const health = computeProjectHealth(seed.projects, seed.tasks, seed.focusSessions, now);
    const stagnant = health.filter((h) => h.stagnant);
    expect(stagnant.some((h) => h.project.id === 'proj-infra')).toBe(true);

    const today = todayIso(now);
    const dates = Array.from({ length: 14 }, (_, i) => shiftIso(today, i - 13));
    const pulse = computeProjectDailyPulse('proj-aigc', seed.tasks, seed.focusSessions, dates);
    expect(pulse).toHaveLength(14);
    expect(pulse.some((p) => p.minutes > 0)).toBe(true);

    const traps = computeProcrastinationTraps(seed.tasks);
    expect(traps.length).toBeGreaterThanOrEqual(2);
    expect(traps.every((t) => t.deferCount >= 3)).toBe(true);
  });

  it('builds elastic macOS status bar text according to density and enabled modules', () => {
    const stats = computeTodayStats(seed.tasks, seed.projects, seed.focusSessions, 5, now);
    const timer = {
      running: true,
      mode: 'pomodoro' as const,
      taskId: 'task-a1',
      startedAt: now.getTime() - 60_000,
      resumedAt: now.getTime() - 60_000,
      accumulatedMs: 0,
      targetSeconds: 25 * 60,
      distractions: 0,
      distractionReasons: [],
      revision: 1,
    };
    const nowMs = now.getTime();

    const standardText = buildElasticStatusBarText(seed.settings, timer, stats, seed.projects, seed.tasks, nowMs);
    expect(standardText).toContain('24:00');
    expect(standardText).toContain(MOTIFS[seed.settings.motif].statusVerb);
    // 标准密度最多 3 段，计时占 1 段
    expect(standardText.split(' · ').length).toBeLessThanOrEqual(3);

    const paused = { ...timer, running: false, resumedAt: null, accumulatedMs: 90_000 };
    const pausedText = buildElasticStatusBarText(seed.settings, paused, stats, seed.projects, seed.tasks, nowMs);
    expect(pausedText.startsWith('⏸ 23:30')).toBe(true);

    const idle = { ...paused, accumulatedMs: 0 };
    expect(buildElasticStatusBarText(seed.settings, idle, stats, seed.projects, seed.tasks, nowMs)).not.toContain(':');

    const iconOnly = buildElasticStatusBarText(
      { ...seed.settings, statusBar: { ...seed.settings.statusBar, density: 'icon' } },
      timer,
      stats,
      seed.projects,
      seed.tasks,
      nowMs,
    );
    expect(iconOnly).toBe('');
  });
});
