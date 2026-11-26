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
      targetSeconds: 25 * 60,
      elapsedSeconds: 60,
      distractions: 0,
      distractionReasons: [],
      sprintLabel: null,
    };

    const standardText = buildElasticStatusBarText(seed.settings, timer, stats, seed.projects, seed.tasks);
    expect(standardText).toContain('24:00');
    expect(standardText).toContain('完成');

    const iconOnly = buildElasticStatusBarText(
      { ...seed.settings, statusBar: { ...seed.settings.statusBar, density: 'icon' } },
      timer,
      stats,
      seed.projects,
      seed.tasks,
    );
    expect(iconOnly).toBe('');
  });
});
