import { useMemo } from 'react';
import { useSandglassStore } from '../store/useSandglassStore';
import { isoDateOfTs, shiftIso, todayIso } from '../utils/date';

/**
 * 主视觉承载的真实数据：
 * - progress：今日投入（含进行中的一轮）/ 每日目标
 * - satellites：活跃项目（星轨中每个项目一颗卫星；亮度 = 今日投入，转速 = 近 7 天活跃度）
 */
export function useHeroData(runningExtraSeconds = 0) {
  const projects = useSandglassStore((s) => s.projects);
  const sessions = useSandglassStore((s) => s.focusSessions);
  const goalHours = useSandglassStore((s) => s.settings.dailyGoalHours);

  const base = useMemo(() => {
    const today = todayIso();
    const weekStart = shiftIso(today, -6);
    const todayByProj = new Map<string, number>();
    const weekByProj = new Map<string, number>();
    let todayMinutes = 0;
    for (const s of sessions) {
      const day = isoDateOfTs(s.endedAt);
      if (day === today) {
        todayMinutes += s.durationMinutes;
        if (s.projectId) todayByProj.set(s.projectId, (todayByProj.get(s.projectId) ?? 0) + s.durationMinutes);
      }
      if (day >= weekStart && s.projectId) {
        weekByProj.set(s.projectId, (weekByProj.get(s.projectId) ?? 0) + s.durationMinutes);
      }
    }
    const active = projects.filter((p) => p.status === 'active' || p.status === 'blocked');
    const maxToday = Math.max(30, ...active.map((p) => todayByProj.get(p.id) ?? 0));
    const satellites = active
      .map((p) => ({
        color: p.color,
        weight: (todayByProj.get(p.id) ?? 0) / maxToday,
        activity: Math.min(1, (weekByProj.get(p.id) ?? 0) / 300),
        minutes: todayByProj.get(p.id) ?? 0,
      }))
      .sort((a, b) => b.minutes - a.minutes)
      .slice(0, 5)
      .map(({ color, weight, activity }) => ({ color, weight, activity }));
    return { todayMinutes, satellites };
  }, [projects, sessions]);

  const goalMinutes = Math.max(60, goalHours * 60);
  return {
    satellites: base.satellites,
    progress: Math.min(1, (base.todayMinutes + runningExtraSeconds / 60) / goalMinutes),
  };
}
