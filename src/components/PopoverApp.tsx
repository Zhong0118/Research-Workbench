import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Check, Pause, Play, Volume2, VolumeX, ArrowUpRight, FolderOpen } from 'lucide-react';
import { computeTodayStats } from '../domain/telemetry';
import { useSandglassStore } from '../store/useSandglassStore';
import { desktopBridge } from '../platform/desktop';
import { formatHoursShort, formatTimerMMSS, todayIso } from '../utils/date';
import { HeroScene } from './hero/HeroScene';
import { useAppearance } from '../hooks/useAppearance';
import { useHeroData } from '../hooks/useHeroData';
import { useTimerClock } from '../hooks/useTimerClock';

/**
 * Lightweight macOS Menu Bar Popover Panel in micro-pixel dot-matrix craft.
 */
export function PopoverApp({ onClosePreview }: { onClosePreview?: () => void }) {
  const {
    tasks,
    projects,
    focusSessions,
    settings,
    sandBurstTick,
    toggleTaskDone,
    toggleFocusRunning,
    setFocusTarget,
    addTask,
    logQuickWin,
    toggleSound,
    setView,
  } = useSandglassStore();

  const [capture, setCapture] = useState('');
  const [captureKind, setCaptureKind] = useState<'todo' | 'win'>('todo');

  const appearance = useAppearance();
  const todayStats = useMemo(
    () => computeTodayStats(tasks, projects, focusSessions, settings.dailyGoalHours),
    [focusSessions, projects, settings.dailyGoalHours, tasks],
  );
  const projectMap = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects]);

  const today = todayIso();
  const activeTop = useMemo(
    () =>
      tasks
        .filter((t) => !t.done)
        .sort((a, b) => {
          const aOver = a.dueDate !== null && a.dueDate < today ? 1 : 0;
          const bOver = b.dueDate !== null && b.dueDate < today ? 1 : 0;
          if (aOver !== bOver) return bOver - aOver;
          if (a.isFocus !== b.isFocus) return Number(b.isFocus) - Number(a.isFocus);
          return (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999');
        })
        .slice(0, 4),
    [tasks, today],
  );

  const { timer, displaySeconds: displaySec, active: timerActive, elapsedSeconds } = useTimerClock();
  const hero = useHeroData(timerActive ? elapsedSeconds : 0);
  const focusTask = timer.taskId ? tasks.find((t) => t.id === timer.taskId) ?? activeTop[0] : activeTop[0];
  const focusProject = focusTask?.projectId ? projectMap.get(focusTask.projectId) ?? null : null;
  const focusLocalPath = focusProject?.localPaths[0] ?? null;

  const submitCapture = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = capture.trim();
    if (!trimmed) return;
    if (captureKind === 'win') {
      await logQuickWin(trimmed, null, 15);
    } else {
      await addTask({ title: trimmed, isFocus: true, dueDate: today });
    }
    setCapture('');
  };

  const openMain = (route: 'today' | 'telemetry') => {
    if (desktopBridge.isDesktop()) {
      void desktopBridge.showMainWindow(route);
    } else {
      setView(route);
      onClosePreview?.();
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: -6, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -4, scale: 0.98 }}
      transition={{ duration: 0.15 }}
      className="flex h-full w-full flex-col rounded-[var(--radius-xl)] p-4"
      style={{
        background: 'var(--bg-popover)',
        color: 'var(--ink-primary)',
        border: '1px solid var(--hairline-strong)',
        boxShadow: 'var(--shadow-float)',
        backdropFilter: 'blur(22px)',
      }}
    >
      {/* Compact Dot-Matrix Focus Header */}
      <div
        className="bg-dot-surface mb-3.5 flex items-center justify-between gap-3 rounded-[var(--radius-lg)] px-3 py-2.5"
        style={{ border: '1px solid var(--hairline-strong)' }}
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <HeroScene
            motif={settings.motif}
            appearance={appearance}
            progress={hero.progress}
            running={timer.running}
            burstTick={sandBurstTick}
            satellites={hero.satellites}
            reducedMotion={settings.motion === 'reduce'}
            persistKey="popover"
            className="h-12 w-12 shrink-0"
          />
          <div className="min-w-0">
            <div className="font-mono-num truncate text-[11px] font-semibold" style={{ color: 'var(--accent-ink)' }}>
              {focusProject ? focusProject.title : timer.running ? 'RUNNING' : 'READY'}
            </div>
            <div className="truncate text-[13px] font-semibold" style={{ color: 'var(--ink-primary)' }}>
              {focusTask ? focusTask.title : '暂无待推进任务'}
            </div>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <span className="font-mono-num text-base font-bold" style={{ color: 'var(--ink-primary)' }}>
            {formatTimerMMSS(displaySec)}
          </span>
          <button
            onClick={() => void toggleFocusRunning()}
            className="px-btn-primary flex h-7 w-7 items-center justify-center rounded-[var(--radius-sm)] text-[var(--on-accent)]"
            style={{ background: 'var(--accent)' }}
            aria-label={timer.running ? '暂停专注' : '开始专注'}
          >
            {timer.running ? <Pause size={13} /> : <Play size={13} />}
          </button>
          <button
            onClick={() => void toggleSound()}
            className="px-btn flex h-7 w-7 items-center justify-center rounded-[var(--radius-sm)]"
            style={{
              background: settings.soundMode !== 'off' ? 'var(--accent-soft)' : 'var(--bg-surface)',
              color: settings.soundMode !== 'off' ? 'var(--accent-ink)' : 'var(--ink-secondary)',
            }}
            aria-label="切换白噪音"
          >
            {settings.soundMode === 'off' ? <VolumeX size={13} /> : <Volume2 size={13} />}
          </button>
        </div>
      </div>

      {/* Today Focus List */}
      <div className="mb-2 flex items-center justify-between px-0.5 text-xs font-semibold" style={{ color: 'var(--ink-muted)' }}>
        <span>今日待办</span>
        <span className="font-mono-num">
          {todayStats.doneCount}/{todayStats.totalCount} · {formatHoursShort(todayStats.focusMinutes)}
        </span>
      </div>

      <div className="mb-3 flex flex-1 flex-col gap-1 overflow-y-auto">
        {activeTop.length === 0 ? (
          <div className="py-6 text-center text-xs" style={{ color: 'var(--ink-muted)' }}>
            今日核心任务已全部完成
          </div>
        ) : (
          activeTop.map((t) => {
            const proj = t.projectId ? projectMap.get(t.projectId) : null;
            return (
              <div
                key={t.id}
                className="group flex w-full items-center gap-2.5 rounded-[var(--radius-md)] px-2.5 py-2 transition-colors hover:bg-[var(--bg-hover)]"
                style={{ background: timer.taskId === t.id ? 'var(--accent-soft)' : undefined }}
              >
                <button
                  type="button"
                  onClick={() => void toggleTaskDone(t.id)}
                  aria-label={`完成「${t.title}」`}
                  title="标记完成"
                  className="flex h-4 w-4 shrink-0 items-center justify-center rounded-[var(--radius-sm)] border hover:bg-[var(--bg-surface)]"
                  style={{
                    borderColor:
                      (t.dueDate !== null && t.dueDate < today) || t.deferCount >= 3
                        ? 'var(--danger)'
                        : 'var(--hairline-strong)',
                  }}
                >
                  <Check size={10} strokeWidth={3} className="opacity-0 group-hover:opacity-40" />
                </button>
                <button
                  type="button"
                  onClick={() => void setFocusTarget(t.id)}
                  title="设为专注目标"
                  className="flex-1 truncate text-left text-[13px] font-medium"
                  style={{ color: timer.taskId === t.id ? 'var(--accent-ink)' : 'var(--ink-primary)' }}
                >
                  {t.title}
                </button>
                {proj && (
                  <span
                    className="shrink-0 rounded-[var(--radius-sm)] px-1.5 py-0.5 text-[11px] font-medium"
                    style={{ background: 'var(--bg-window)', color: 'var(--ink-muted)' }}
                  >
                    {proj.tag}
                  </span>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Quick Capture */}
      <form
        onSubmit={(e) => void submitCapture(e)}
        className="mb-3 rounded-[var(--radius-md)] p-1.5"
        style={{ background: 'var(--bg-window)', border: '1px solid var(--hairline)' }}
      >
        <div className="mb-1.5 flex gap-1 px-1">
          <button
            type="button"
            onClick={() => setCaptureKind('todo')}
            className={`rounded-[var(--radius-sm)] px-2 py-0.5 text-[11px] font-semibold ${
              captureKind === 'todo' ? 'bg-[var(--bg-surface)] text-[var(--ink-primary)]' : 'text-[var(--ink-muted)]'
            }`}
          >
            记待办
          </button>
          <button
            type="button"
            onClick={() => setCaptureKind('win')}
            className={`rounded-[var(--radius-sm)] px-2 py-0.5 text-[11px] font-semibold ${
              captureKind === 'win' ? 'bg-[var(--bg-surface)] text-[var(--ink-primary)]' : 'text-[var(--ink-muted)]'
            }`}
          >
            补记已完成
          </button>
        </div>
        <div className="flex items-center gap-1.5 pl-1.5">
          <input
            value={capture}
            onChange={(e) => setCapture(e.target.value)}
            placeholder={captureKind === 'win' ? '记录刚完成的计划外事项…' : '添加一条新任务，回车保存…'}
            className="flex-1 bg-transparent text-[13px] outline-none"
            style={{ color: 'var(--ink-primary)' }}
          />
          <button
            type="submit"
            className="px-btn-primary h-7 rounded-[var(--radius-sm)] px-2.5 text-xs font-semibold text-[var(--on-accent)]"
            style={{ background: 'var(--accent)' }}
          >
            {captureKind === 'win' ? '记录' : '添加'}
          </button>
        </div>
      </form>

      {/* Footer */}
      <div
        className="flex items-center justify-between pt-2.5 text-xs"
        style={{ borderTop: '1px solid var(--hairline)', color: 'var(--ink-muted)' }}
      >
        <span className="font-mono-num truncate">
          {focusLocalPath ? (
            <button
              type="button"
              onClick={() => void desktopBridge.openLocalPath(focusLocalPath.path)}
              className="inline-flex items-center gap-1 font-sans font-medium hover:text-[var(--accent-ink)]"
            >
              <FolderOpen size={12} />
              打开：{focusLocalPath.label}
            </button>
          ) : todayStats.nextEvent ? (
            `NEXT ${todayStats.nextEvent.task.scheduledStart} (${formatHoursShort(Math.max(0, todayStats.nextEvent.minutesUntil))})`
          ) : (
            '今日后续无排期'
          )}
        </span>
        <div className="flex shrink-0 items-center gap-1">
          <button
            onClick={() => openMain('telemetry')}
            className="rounded-[var(--radius-sm)] px-2 py-1 text-xs font-semibold"
            style={{ color: 'var(--accent-ink)' }}
          >
            统计
          </button>
          <button
            onClick={() => openMain('today')}
            className="flex items-center gap-0.5 rounded-[var(--radius-sm)] px-2 py-1 text-xs font-semibold"
            style={{ color: 'var(--ink-secondary)' }}
          >
            主窗口
            <ArrowUpRight size={12} />
          </button>
        </div>
      </div>
    </motion.div>
  );
}
