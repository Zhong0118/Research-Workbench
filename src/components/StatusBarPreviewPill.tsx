import { useMemo } from 'react';
import { buildElasticStatusBarText, computeTodayStats } from '../domain/telemetry';
import { useTimerClock } from '../hooks/useTimerClock';
import { useSandglassStore } from '../store/useSandglassStore';
import { MotifIcon } from './MotifIcon';

/** 窗口内的状态栏预览：文字与 Rust 端状态栏同构（含暂停标记） */
export function StatusBarPreviewPill({
  active,
  onClick,
  fallback,
}: {
  active: boolean;
  onClick: () => void;
  fallback: string;
}) {
  const tasks = useSandglassStore((s) => s.tasks);
  const projects = useSandglassStore((s) => s.projects);
  const focusSessions = useSandglassStore((s) => s.focusSessions);
  const settings = useSandglassStore((s) => s.settings);
  const { timer, elapsedSeconds } = useTimerClock();

  const todayStats = useMemo(
    () => computeTodayStats(tasks, projects, focusSessions, settings.dailyGoalHours),
    [focusSessions, projects, settings.dailyGoalHours, tasks],
  );
  // elapsedSeconds 让文字按秒刷新
  const text = useMemo(
    () => buildElasticStatusBarText(settings, timer, todayStats, projects, tasks),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [settings, timer, todayStats, projects, tasks, elapsedSeconds],
  );

  return (
    <button
      onClick={onClick}
      title="预览 macOS 状态栏下拉面板"
      className="px-btn font-mono-num hidden h-8 items-center gap-2 rounded-[var(--radius-md)] px-2.5 text-xs font-medium md:inline-flex"
      style={{
        background: active ? 'var(--accent)' : 'var(--bg-surface)',
        color: active ? 'var(--on-accent)' : 'var(--accent-ink)',
      }}
    >
      <MotifIcon motif={settings.motif} size={13} />
      <span className="max-w-[290px] truncate">{text || fallback}</span>
    </button>
  );
}
