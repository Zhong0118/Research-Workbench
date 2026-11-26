import {
  daysFromToday,
  formatHoursShort,
  formatTimerMMSS,
  isoDateOfTs,
  minutesUntilTime,
  shiftIso,
  todayIso,
} from '../utils/date';
import { MOTIFS } from './motifs';
import type {
  ActiveTimerState,
  AppSettings,
  FocusSession,
  Project,
  Task,
} from './types';

export interface StrataSegment {
  projectId: string | null;
  label: string;
  color: string;
  minutes: number;
  percent: number;
}

export interface TodayStats {
  todayDate: string;
  doneCount: number;
  totalCount: number;
  completionRate: number;
  focusMinutes: number;
  grade: 'S' | 'A' | 'B' | 'C';
  strata: StrataSegment[];
  nextEvent: { task: Task; minutesUntil: number } | null;
  completedToday: Task[];
}

export function computeTodayStats(
  tasks: Task[],
  projects: Project[],
  sessions: FocusSession[],
  dailyGoalHours: number,
  now = new Date(),
): TodayStats {
  const today = todayIso(now);
  const projectMap = new Map(projects.map((p) => [p.id, p]));

  const completedToday = tasks
    .filter((t) => t.done && t.completedAt !== null && isoDateOfTs(t.completedAt) === today)
    .sort((a, b) => (a.completedAt ?? 0) - (b.completedAt ?? 0));

  const activeToday = tasks.filter(
    (t) =>
      !t.done &&
      (t.isFocus ||
        (t.dueDate !== null && t.dueDate <= today) ||
        t.scheduledDate === today),
  );

  const doneCount = completedToday.length;
  const totalCount = Math.max(doneCount + activeToday.length, doneCount);
  const completionRate = totalCount === 0 ? 0 : Math.round((doneCount / totalCount) * 100);

  const todaySessions = sessions.filter((s) => isoDateOfTs(s.endedAt) === today);
  const focusMinutes = todaySessions.reduce((sum, s) => sum + s.durationMinutes, 0);

  // Project strata distribution for today (using focus sessions + completed quick wins)
  const bucket = new Map<string, { projectId: string | null; label: string; color: string; minutes: number }>();
  const addMinutes = (projectId: string | null, mins: number) => {
    const key = projectId ?? '__general';
    const proj = projectId ? projectMap.get(projectId) : undefined;
    const prev = bucket.get(key) ?? {
      projectId,
      label: proj ? proj.title : '日常推进',
      color: proj ? proj.color : '#64748b',
      minutes: 0,
    };
    prev.minutes += mins;
    bucket.set(key, prev);
  };

  for (const s of todaySessions) {
    addMinutes(s.projectId, s.durationMinutes);
  }
  if (bucket.size === 0) {
    for (const t of completedToday) {
      addMinutes(t.projectId, Math.max(t.actualMinutes || t.estimatedMinutes || 20, 10));
    }
  }

  const totalStrataMinutes = [...bucket.values()].reduce((acc, x) => acc + x.minutes, 0) || 1;
  const strata: StrataSegment[] = [...bucket.values()]
    .sort((a, b) => b.minutes - a.minutes)
    .map((item) => ({
      ...item,
      percent: Math.round((item.minutes / totalStrataMinutes) * 100),
    }));

  // Next scheduled event today
  const upcomingScheduled = tasks
    .filter((t) => !t.done && t.scheduledDate === today && t.scheduledStart)
    .map((task) => ({ task, minutesUntil: minutesUntilTime(task.scheduledStart!, now) }))
    .filter((item) => item.minutesUntil >= -10)
    .sort((a, b) => a.minutesUntil - b.minutesUntil);

  const goalMinutes = Math.max(60, dailyGoalHours * 60);
  const score = (focusMinutes / goalMinutes) * 0.55 + (completionRate / 100) * 0.45;
  const grade: 'S' | 'A' | 'B' | 'C' =
    score >= 0.85 ? 'S' : score >= 0.6 ? 'A' : score >= 0.35 ? 'B' : 'C';

  return {
    todayDate: today,
    doneCount,
    totalCount,
    completionRate,
    focusMinutes,
    grade,
    strata,
    nextEvent: upcomingScheduled[0] ?? null,
    completedToday,
  };
}

export interface WeeklyTelemetry {
  thisWeekMinutes: number;
  lastWeekMinutes: number;
  weekDeltaMinutes: number;
  completedThisWeek: number;
  onTimeRate: number;
  currentOverdueCount: number;
  distractionsThisWeek: number;
  topDistractionReason: string;
  streakDays: number;
}

export function computeWeeklyTelemetry(
  tasks: Task[],
  sessions: FocusSession[],
  now = new Date(),
): WeeklyTelemetry {
  const today = todayIso(now);
  const weekStart = shiftIso(today, -6);
  const prevWeekStart = shiftIso(today, -13);

  let thisWeekMinutes = 0;
  let lastWeekMinutes = 0;
  let distractionsThisWeek = 0;
  const reasonCounts = new Map<string, number>();
  const activeDates = new Set<string>();

  for (const s of sessions) {
    const day = isoDateOfTs(s.endedAt);
    if (s.durationMinutes > 0) activeDates.add(day);
    if (day >= weekStart && day <= today) {
      thisWeekMinutes += s.durationMinutes;
      distractionsThisWeek += s.distractions;
      for (const reason of s.distractionReasons) {
        reasonCounts.set(reason, (reasonCounts.get(reason) ?? 0) + 1);
      }
    } else if (day >= prevWeekStart && day < weekStart) {
      lastWeekMinutes += s.durationMinutes;
    }
  }

  let completedThisWeek = 0;
  let onTimeNumerator = 0;
  let onTimeDenominator = 0;
  let currentOverdueCount = 0;

  for (const t of tasks) {
    if (!t.done && t.dueDate && t.dueDate < today) {
      currentOverdueCount += 1;
      onTimeDenominator += 1;
    }
    if (t.done && t.completedAt !== null) {
      const day = isoDateOfTs(t.completedAt);
      activeDates.add(day);
      if (day >= weekStart && day <= today) {
        completedThisWeek += 1;
        if (t.dueDate) {
          onTimeDenominator += 1;
          if (day <= t.dueDate) onTimeNumerator += 1;
        }
      }
    }
  }

  let streakDays = 0;
  for (let i = 0; i < 365; i += 1) {
    const d = shiftIso(today, -i);
    if (activeDates.has(d)) streakDays += 1;
    else if (i === 0) continue; // allow today not yet finished
    else break;
  }

  const topReason = [...reasonCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? '暂无明显干扰';
  const onTimeRate =
    onTimeDenominator === 0 ? 100 : Math.round((onTimeNumerator / onTimeDenominator) * 100);

  return {
    thisWeekMinutes,
    lastWeekMinutes,
    weekDeltaMinutes: thisWeekMinutes - lastWeekMinutes,
    completedThisWeek,
    onTimeRate,
    currentOverdueCount,
    distractionsThisWeek,
    topDistractionReason: topReason,
    streakDays,
  };
}

export interface PolarHourBucket {
  hour: number; // 0..23
  minutes: number;
  ratio: number; // 0..1
}

export function computePolarClock(sessions: FocusSession[]): {
  buckets: PolarHourBucket[];
  peakHour: number;
  peakWindowLabel: string;
} {
  const mins = new Array<number>(24).fill(0);
  for (const s of sessions) {
    const h = new Date(s.startedAt).getHours();
    mins[h] += s.durationMinutes;
  }
  const maxVal = Math.max(...mins, 1);
  let peakHour = 10;
  let bestSum = -1;
  for (let h = 0; h < 24; h += 1) {
    const windowSum = mins[h] + mins[(h + 1) % 24];
    if (windowSum > bestSum) {
      bestSum = windowSum;
      peakHour = h;
    }
  }
  const pad = (n: number) => `${String(n % 24).padStart(2, '0')}:00`;
  return {
    buckets: mins.map((m, hour) => ({ hour, minutes: m, ratio: m / maxVal })),
    peakHour,
    peakWindowLabel: bestSum > 0 ? `${pad(peakHour)}–${pad(peakHour + 2)}` : '待积累',
  };
}

export interface DailyTrendPoint {
  date: string;
  label: string;
  focusMinutes: number;
  completedTasks: number;
}

export function computeDailyTrend(
  tasks: Task[],
  sessions: FocusSession[],
  days = 14,
  now = new Date(),
): DailyTrendPoint[] {
  const today = todayIso(now);
  const map = new Map<string, DailyTrendPoint>();
  for (let i = days - 1; i >= 0; i -= 1) {
    const date = shiftIso(today, -i);
    map.set(date, {
      date,
      label: date.slice(5).replace('-', '/'),
      focusMinutes: 0,
      completedTasks: 0,
    });
  }
  for (const s of sessions) {
    const pt = map.get(isoDateOfTs(s.endedAt));
    if (pt) pt.focusMinutes += s.durationMinutes;
  }
  for (const t of tasks) {
    if (t.done && t.completedAt !== null) {
      const pt = map.get(isoDateOfTs(t.completedAt));
      if (pt) pt.completedTasks += 1;
    }
  }
  return [...map.values()];
}

export interface DeepFlowDistribution {
  fragmentCount: number; // < 15m
  standardCount: number; // 15-29m
  deepCount: number; // >= 30m
  deepPercent: number;
  longestSessionMinutes: number;
  averageSessionMinutes: number;
}

export function computeDeepFlowDistribution(sessions: FocusSession[]): DeepFlowDistribution {
  if (sessions.length === 0) {
    return {
      fragmentCount: 0,
      standardCount: 0,
      deepCount: 0,
      deepPercent: 0,
      longestSessionMinutes: 0,
      averageSessionMinutes: 0,
    };
  }
  let fragmentCount = 0;
  let standardCount = 0;
  let deepCount = 0;
  let longest = 0;
  let sum = 0;
  for (const s of sessions) {
    sum += s.durationMinutes;
    if (s.durationMinutes > longest) longest = s.durationMinutes;
    if (s.durationMinutes < 15) fragmentCount += 1;
    else if (s.durationMinutes < 30) standardCount += 1;
    else deepCount += 1;
  }
  return {
    fragmentCount,
    standardCount,
    deepCount,
    deepPercent: Math.round((deepCount / sessions.length) * 100),
    longestSessionMinutes: longest,
    averageSessionMinutes: Math.round(sum / sessions.length),
  };
}

export interface HeatmapDay {
  date: string;
  focusMinutes: number;
  completedTasks: number;
  level: 0 | 1 | 2 | 3 | 4;
}

export function computeHeatmap90(
  tasks: Task[],
  sessions: FocusSession[],
  days = 90,
  now = new Date(),
): HeatmapDay[] {
  const today = todayIso(now);
  const map = new Map<string, { focusMinutes: number; completedTasks: number }>();
  for (let i = days - 1; i >= 0; i -= 1) {
    map.set(shiftIso(today, -i), { focusMinutes: 0, completedTasks: 0 });
  }
  for (const s of sessions) {
    const d = map.get(isoDateOfTs(s.endedAt));
    if (d) d.focusMinutes += s.durationMinutes;
  }
  for (const t of tasks) {
    if (t.done && t.completedAt !== null) {
      const d = map.get(isoDateOfTs(t.completedAt));
      if (d) d.completedTasks += 1;
    }
  }
  return [...map.entries()].map(([date, info]) => {
    const score = info.focusMinutes + info.completedTasks * 20;
    const level: 0 | 1 | 2 | 3 | 4 =
      score === 0 ? 0 : score < 60 ? 1 : score < 140 ? 2 : score < 240 ? 3 : 4;
    return { date, ...info, level };
  });
}

export interface ProjectHealthItem {
  project: Project;
  totalTasks: number;
  doneTasks: number;
  progressPercent: number;
  totalFocusMinutes: number;
  daysLeft: number | null;
  daysSinceActivity: number;
  stagnant: boolean;
  atRisk: boolean;
  nextTask: Task | null;
}

export function computeProjectHealth(
  projects: Project[],
  tasks: Task[],
  sessions: FocusSession[],
  now = new Date(),
): ProjectHealthItem[] {
  const today = todayIso(now);
  const nowTs = now.getTime();

  return projects.map((project) => {
    const projTasks = tasks.filter((t) => t.projectId === project.id);
    const doneTasks = projTasks.filter((t) => t.done).length;
    const totalTasks = projTasks.length;
    const progressPercent =
      project.status === 'done'
        ? 100
        : totalTasks === 0
          ? 0
          : Math.round((doneTasks / totalTasks) * 100);

    const projSessions = sessions.filter((s) => s.projectId === project.id);
    const totalFocusMinutes = projSessions.reduce((acc, s) => acc + s.durationMinutes, 0);

    const lastActivityTs = Math.max(
      project.updatedAt,
      ...projTasks.map((t) => t.updatedAt),
      ...projSessions.map((s) => s.endedAt),
    );
    const daysSinceActivity = Math.max(0, Math.floor((nowTs - lastActivityTs) / 86_400_000));
    const daysLeft = project.deadline ? daysFromToday(project.deadline, today) : null;
    const stagnant = project.status === 'active' && daysSinceActivity >= 5;
    const atRisk =
      project.status !== 'done' &&
      daysLeft !== null &&
      daysLeft <= 7 &&
      progressPercent < 85;

    const nextTask =
      projTasks
        .filter((t) => !t.done)
        .sort((a, b) => Number(b.isFocus) - Number(a.isFocus) || (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999'))[0] ??
      null;

    return {
      project,
      totalTasks,
      doneTasks,
      progressPercent,
      totalFocusMinutes,
      daysLeft,
      daysSinceActivity,
      stagnant,
      atRisk,
      nextTask,
    };
  });
}

export function computeProcrastinationTraps(tasks: Task[]): Task[] {
  return tasks
    .filter((t) => !t.done && t.deferCount >= 3)
    .sort((a, b) => b.deferCount - a.deferCount);
}

export interface ProjectDayPulse {
  date: string;
  minutes: number;
  completed: number;
  level: 0 | 1 | 2 | 3 | 4;
}

/**
 * Computes daily real effort per project for the Dual-Layer Gantt & Project Tracks
 * so planned schedules can be contrasted directly against real daily execution.
 */
export function computeProjectDailyPulse(
  projectId: string,
  tasks: Task[],
  sessions: FocusSession[],
  dates: string[],
): ProjectDayPulse[] {
  const map = new Map<string, { minutes: number; completed: number }>();
  for (const d of dates) {
    map.set(d, { minutes: 0, completed: 0 });
  }
  for (const s of sessions) {
    if (s.projectId !== projectId) continue;
    const cell = map.get(isoDateOfTs(s.endedAt));
    if (cell) cell.minutes += s.durationMinutes;
  }
  for (const t of tasks) {
    if (t.projectId !== projectId || !t.done || t.completedAt === null) continue;
    const cell = map.get(isoDateOfTs(t.completedAt));
    if (cell) cell.completed += 1;
  }
  return dates.map((date) => {
    const info = map.get(date) ?? { minutes: 0, completed: 0 };
    const score = info.minutes + info.completed * 20;
    const level: 0 | 1 | 2 | 3 | 4 =
      score === 0 ? 0 : score < 35 ? 1 : score < 80 ? 2 : score < 140 ? 3 : 4;
    return { date, ...info, level };
  });
}

export function buildElasticStatusBarText(
  settings: AppSettings,
  timer: ActiveTimerState,
  todayStats: TodayStats,
  projects: Project[],
  tasks: Task[],
): string {
  const cfg = settings.statusBar;
  if (cfg.density === 'icon') return '';

  const motif = MOTIFS[settings.motif];
  const parts: string[] = [];

  if (cfg.showFocusTimer && timer.running) {
    const displaySec =
      timer.mode === 'stopwatch'
        ? timer.elapsedSeconds
        : Math.max(0, timer.targetSeconds - timer.elapsedSeconds);
    const focusTask = timer.taskId ? tasks.find((t) => t.id === timer.taskId) : null;
    const titleShort = focusTask
      ? focusTask.title.slice(0, cfg.density === 'compact' ? 6 : 10)
      : '专注';
    parts.push(`${formatTimerMMSS(displaySec)} ${titleShort}`);
  }

  if (cfg.showTodayProgress) {
    parts.push(
      cfg.density === 'compact'
        ? `${todayStats.doneCount}/${todayStats.totalCount}`
        : `${motif.statusVerb} ${todayStats.doneCount}/${todayStats.totalCount}`,
    );
  }

  if (cfg.showNextEvent && todayStats.nextEvent && cfg.density === 'standard') {
    const { task, minutesUntil } = todayStats.nextEvent;
    const shortName = task.title.length > 6 ? `${task.title.slice(0, 6)}` : task.title;
    const timeBadge =
      minutesUntil <= 0 ? '进行中' : minutesUntil < 60 ? `${minutesUntil}m后` : task.scheduledStart ?? '';
    parts.push(`${timeBadge} ${shortName}`.trim());
  }

  if (cfg.showPinnedDdl) {
    const ddlProj =
      (cfg.pinnedDdlProjectId
        ? projects.find((p) => p.id === cfg.pinnedDdlProjectId && p.deadline)
        : null) ??
      projects
        .filter((p) => p.status !== 'done' && p.deadline)
        .sort((a, b) => a.deadline!.localeCompare(b.deadline!))[0];

    if (ddlProj && ddlProj.deadline) {
      const left = daysFromToday(ddlProj.deadline, todayStats.todayDate);
      const shortProj = ddlProj.title.split(/\s+/)[0]?.slice(0, 6) || ddlProj.title.slice(0, 5);
      parts.push(`${shortProj} ${left >= 0 ? `${left}d` : `超${-left}d`}`);
    }
  }

  if (cfg.showTodayHours) {
    parts.push(formatHoursShort(todayStats.focusMinutes));
  }

  return parts.slice(0, cfg.density === 'compact' ? 2 : 3).join(' · ');
}
