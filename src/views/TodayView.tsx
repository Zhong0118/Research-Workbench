import { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Check,
  Play,
  Pause,
  Plus,
  Maximize2,
  Volume2,
  VolumeX,
  AlertCircle,
  Sparkles,
  FolderOpen,
  ExternalLink,
  ArrowUpRight,
  ChevronDown,
  ChevronRight,
  PackageCheck,
  Flag,
} from 'lucide-react';
import {
  computeProjectDailyPulse,
  computeProjectHealth,
  computeTodayStats,
} from '../domain/telemetry';
import {
  DELIVERABLE_STATUS_LABEL,
  type DeliverableStatus,
  type FocusMode,
  type Task,
} from '../domain/types';
import { desktopBridge } from '../platform/desktop';
import { useSandglassStore } from '../store/useSandglassStore';
import {
  daysFromToday,
  formatHoursShort,
  formatTimeHHMM,
  formatTimerMMSS,
  shiftIso,
  todayIso,
} from '../utils/date';
import { AmbientEmblem } from '../components/AmbientEmblem';
import { PixelClock } from '../components/PixelClock';
import { PixelMeter } from '../components/PixelMeter';

function isDarkActive(mode: 'system' | 'light' | 'dark'): boolean {
  if (mode === 'dark') return true;
  if (mode === 'light') return false;
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches;
}

const DELIVERABLE_TONE: Record<DeliverableStatus, { bg: string; fg: string }> = {
  not_started: { bg: 'var(--bg-window)', fg: 'var(--ink-muted)' },
  in_progress: { bg: 'var(--accent-soft)', fg: 'var(--accent-ink)' },
  review: { bg: 'var(--warning-soft)', fg: 'var(--warning)' },
  delivered: { bg: 'var(--success-soft)', fg: 'var(--success)' },
  rework: { bg: 'var(--danger-soft)', fg: 'var(--danger)' },
};

export function TodayView() {
  const {
    tasks,
    projects,
    focusSessions,
    settings,
    timer,
    sandBurstTick,
    setView,
    setHyperfocusOpen,
    setSelectedProjectId,
    openTaskDialog,
    logQuickWin,
    toggleTaskDone,
    cycleDeliverableStatus,
    startFocus,
    toggleFocusRunning,
    finishFocusSession,
    logDistraction,
    setSoundMode,
    showToast,
  } = useSandglassStore();

  const [tagFilter, setTagFilter] = useState('全部');
  const [collapsedTracks, setCollapsedTracks] = useState<Record<string, boolean>>({});
  const [quickWinText, setQuickWinText] = useState('');

  const today = todayIso();
  const dark = isDarkActive(settings.themeMode);
  const pulseDates = useMemo(
    () => Array.from({ length: 14 }, (_, i) => shiftIso(today, i - 13)),
    [today],
  );

  const todayStats = useMemo(
    () => computeTodayStats(tasks, projects, focusSessions, settings.dailyGoalHours),
    [focusSessions, projects, settings.dailyGoalHours, tasks],
  );
  const projectHealth = useMemo(
    () => computeProjectHealth(projects, tasks, focusSessions),
    [focusSessions, projects, tasks],
  );

  const activeTracks = useMemo(
    () =>
      projectHealth.filter(
        (h) => h.project.status !== 'done' && (tagFilter === '全部' || h.project.tag === tagFilter),
      ),
    [projectHealth, tagFilter],
  );

  const tags = useMemo(() => {
    const set = new Set<string>(['全部']);
    for (const p of projects) {
      if (p.status !== 'done') set.add(p.tag);
    }
    return [...set];
  }, [projects]);

  const upcomingDeliverables = useMemo(() => {
    const list: Array<{
      projectId: string;
      projectTitle: string;
      stakeholder: string;
      projectColor: string;
      deliverable: (typeof projects)[number]['deliverables'][number];
    }> = [];
    for (const p of projects) {
      if (p.status === 'done') continue;
      for (const d of p.deliverables) {
        if (d.status !== 'delivered') {
          list.push({
            projectId: p.id,
            projectTitle: p.title,
            stakeholder: p.stakeholder,
            projectColor: p.color,
            deliverable: d,
          });
        }
      }
    }
    return list
      .sort((a, b) => (a.deliverable.targetDate ?? '9999').localeCompare(b.deliverable.targetDate ?? '9999'))
      .slice(0, 6);
  }, [projects]);

  const activeFocusTask: Task | null =
    (timer.taskId ? tasks.find((t) => t.id === timer.taskId) : null) ??
    tasks.find((t) => !t.done && t.isFocus) ??
    tasks.find((t) => !t.done) ??
    null;

  const activeFocusProj = activeFocusTask?.projectId
    ? projects.find((p) => p.id === activeFocusTask.projectId) ?? null
    : null;
  const activeFocusMs =
    activeFocusProj && activeFocusTask?.milestoneId
      ? activeFocusProj.milestones.find((m) => m.id === activeFocusTask.milestoneId) ?? null
      : null;

  const displaySec =
    timer.mode === 'stopwatch'
      ? timer.elapsedSeconds
      : Math.max(0, timer.targetSeconds - timer.elapsedSeconds);

  const emblemProgress = timer.running
    ? timer.mode === 'stopwatch'
      ? Math.min(0.95, 0.25 + timer.elapsedSeconds / 3600)
      : Math.min(0.95, Math.max(0.12, timer.elapsedSeconds / Math.max(1, timer.targetSeconds)))
    : Math.max(0.15, todayStats.completionRate / 100);

  const handleOpenLocalPath = async (path: string) => {
    const res = await desktopBridge.openLocalPath(path);
    showToast(res.message);
  };

  const handleSwitchTimerMode = (mode: FocusMode) => {
    startFocus(activeFocusTask?.id ?? null, mode, settings.pomodoroMinutes);
  };

  const handleQuickWin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickWinText.trim()) return;
    await logQuickWin(quickWinText, activeFocusProj?.id ?? null, 20);
    setQuickWinText('');
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18 }}
      className="flex flex-col gap-5"
    >
      {/* ==================== MICRO-PIXEL FOCUS INSTRUMENT ==================== */}
      <section
        className="rounded-[10px] px-5 py-4"
        style={{
          background: 'var(--bg-surface)',
          border: '1px solid var(--hairline-strong)',
          boxShadow: 'var(--shadow-card)',
        }}
      >
        <div className="grid grid-cols-1 items-center gap-5 lg:grid-cols-[96px_minmax(0,1.45fr)_minmax(240px,0.85fr)]">
          <div
            className="bg-dot-surface flex h-[100px] w-[96px] items-center justify-center rounded-[8px]"
            style={{ border: '1px solid var(--hairline)' }}
          >
            <AmbientEmblem
              motif={settings.motif}
              progress={emblemProgress}
              running={timer.running}
              burstTick={sandBurstTick}
              size={78}
              surface={dark ? 'dark' : 'light'}
              reducedMotion={settings.motion === 'reduce'}
            />
          </div>

          <div className="min-w-0">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2 text-xs font-medium" style={{ color: 'var(--ink-muted)' }}>
                <span
                  className="h-2 w-2 shrink-0 rounded-[2px]"
                  style={{ background: activeFocusProj?.color ?? 'var(--accent)' }}
                />
                <span className="truncate">
                  {activeFocusProj ? activeFocusProj.title : '当前专注'}
                  {activeFocusMs ? ` / ${activeFocusMs.title}` : ''}
                </span>
              </div>

              <div
                className="relative flex shrink-0 rounded-[6px] p-0.5 text-xs"
                style={{ background: 'var(--bg-window)' }}
              >
                {(['pomodoro', 'stopwatch', 'sprint'] as FocusMode[]).map((m) => {
                  const active = timer.mode === m;
                  return (
                    <button
                      key={m}
                      onClick={() => handleSwitchTimerMode(m)}
                      className="relative z-10 rounded-[4px] px-2.5 py-0.5 font-medium transition-colors"
                      style={{ color: active ? 'var(--ink-primary)' : 'var(--ink-muted)' }}
                    >
                      {active && (
                        <motion.span
                          layoutId="focus-mode-pill"
                          transition={{ duration: 0.14 }}
                          className="absolute inset-0 -z-10 rounded-[4px]"
                          style={{ background: 'var(--bg-surface)', boxShadow: 'var(--shadow-card)' }}
                        />
                      )}
                      {m === 'pomodoro' ? '番茄' : m === 'stopwatch' ? '正计时' : '冲刺'}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-4">
              <PixelClock value={formatTimerMMSS(displaySec)} dotSize={4.4} gap={1.4} running={timer.running} />
              {activeFocusTask ? (
                <button
                  type="button"
                  onClick={() => openTaskDialog({ taskId: activeFocusTask.id })}
                  className="min-w-0 flex-1 truncate text-left text-[15px] font-semibold transition-colors hover:text-[var(--accent-ink)]"
                  style={{ color: 'var(--ink-primary)' }}
                >
                  {activeFocusTask.title}
                </button>
              ) : (
                <span className="text-sm" style={{ color: 'var(--ink-muted)' }}>
                  从下方任意项目轨道选择任务开始推进
                </span>
              )}
            </div>

            <div className="mt-3.5 flex flex-wrap items-center gap-2">
              <button
                onClick={() => {
                  if (!timer.running && timer.elapsedSeconds === 0 && activeFocusTask) {
                    startFocus(activeFocusTask.id, timer.mode);
                  } else {
                    toggleFocusRunning();
                  }
                }}
                className="px-btn-primary flex h-8 items-center gap-1.5 rounded-[6px] px-3.5 text-xs font-semibold text-white"
                style={{ background: 'var(--accent)' }}
              >
                {timer.running ? <Pause size={13} /> : <Play size={13} />}
                {timer.running ? '暂停' : '开始专注'}
              </button>

              {activeFocusTask && (
                <button
                  onClick={() => {
                    if (timer.elapsedSeconds >= 30) void finishFocusSession(true);
                    else void toggleTaskDone(activeFocusTask.id);
                  }}
                  className="flex h-8 items-center gap-1.5 rounded-[6px] px-3 text-xs font-semibold hover:bg-[var(--bg-hover)]"
                  style={{ background: 'var(--bg-window)', color: 'var(--ink-primary)' }}
                >
                  <Check size={13} />
                  完成任务
                </button>
              )}

              <button
                onClick={() => void setSoundMode(settings.soundMode === 'off' ? 'sand' : 'off')}
                className="flex h-8 items-center gap-1.5 rounded-[6px] px-2.5 text-xs font-medium"
                style={{
                  background: settings.soundMode !== 'off' ? 'var(--accent-soft)' : 'var(--bg-window)',
                  color: settings.soundMode !== 'off' ? 'var(--accent-ink)' : 'var(--ink-secondary)',
                }}
              >
                {settings.soundMode === 'off' ? <VolumeX size={13} /> : <Volume2 size={13} />}
                {settings.soundMode === 'off' ? '白噪音' : '白噪音 · 开'}
              </button>

              <button
                onClick={() => logDistraction('临时消息打断')}
                className="flex h-8 items-center gap-1.5 rounded-[6px] px-2.5 text-xs font-medium hover:bg-[var(--bg-hover)]"
                style={{ background: 'var(--bg-window)', color: 'var(--ink-secondary)' }}
              >
                <AlertCircle size={13} />
                记分心 ({timer.distractions})
              </button>

              <button
                onClick={() => setHyperfocusOpen(true)}
                className="flex h-8 items-center gap-1.5 rounded-[6px] px-2.5 text-xs font-medium hover:bg-[var(--bg-hover)]"
                style={{ background: 'var(--bg-window)', color: 'var(--ink-secondary)' }}
              >
                <Maximize2 size={13} />
                全屏
              </button>
            </div>
          </div>

          <div
            className="flex flex-col justify-between pl-0 lg:border-l lg:pl-5"
            style={{ borderColor: 'var(--hairline-strong)' }}
          >
            <div className="mb-2 flex items-center justify-between text-xs">
              <strong className="text-[13px] font-semibold">今日项目投入</strong>
              <span className="font-mono-num font-medium" style={{ color: 'var(--ink-muted)' }}>
                {todayStats.doneCount}/{todayStats.totalCount} · {formatHoursShort(todayStats.focusMinutes)}
              </span>
            </div>

            <div className="mb-2.5">
              <PixelMeter
                blocks={20}
                height={9}
                segments={todayStats.strata.map((seg, idx) => ({
                  percent: seg.percent,
                  color:
                    idx === 0
                      ? 'var(--accent)'
                      : idx === 1
                        ? 'var(--ink-secondary)'
                        : idx === 2
                          ? '#0284C7'
                          : 'var(--success)',
                }))}
              />
            </div>

            <div className="flex flex-col gap-1 text-xs" style={{ color: 'var(--ink-secondary)' }}>
              {todayStats.strata.slice(0, 3).map((seg, idx) => (
                <div key={seg.label} className="font-mono-num flex items-center justify-between gap-2">
                  <span className="inline-flex min-w-0 items-center gap-1.5 font-sans">
                    <span
                      className="h-2 w-2 shrink-0 rounded-[2px]"
                      style={{
                        background:
                          idx === 0 ? 'var(--accent)' : idx === 1 ? 'var(--ink-secondary)' : '#0284C7',
                      }}
                    />
                    <span className="truncate">{seg.label}</span>
                  </span>
                  <span className="shrink-0 font-semibold" style={{ color: 'var(--ink-primary)' }}>
                    {seg.percent}%
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ==================== MULTI-PROJECT COMMAND DECK + DELIVERABLE RADAR ==================== */}
      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1.68fr)_minmax(300px,0.88fr)]">
        {/* Left: Horizontal Long-Term Project Tracks */}
        <div className="flex flex-col gap-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <h2 className="mr-2 text-[14px] font-bold">活跃长期项目轨道</h2>
              {tags.map((t) => (
                <button
                  key={t}
                  onClick={() => setTagFilter(t)}
                  className="rounded-[5px] px-2.5 py-1 text-xs font-medium transition-colors"
                  style={{
                    background: tagFilter === t ? 'var(--accent-soft)' : 'var(--bg-surface)',
                    color: tagFilter === t ? 'var(--accent-ink)' : 'var(--ink-muted)',
                  }}
                >
                  {t === '全部' ? t : `#${t}`}
                </button>
              ))}
            </div>

            <button
              onClick={() => setView('calendar')}
              className="flex items-center gap-1 rounded-[5px] px-2.5 py-1 text-xs font-medium hover:bg-[var(--accent-soft)]"
              style={{ color: 'var(--accent-ink)' }}
            >
              打开双层甘特时间轴
              <ArrowUpRight size={13} />
            </button>
          </div>

          {activeTracks.map((item, idx) => {
            const p = item.project;
            const projTasks = tasks.filter((t) => t.projectId === p.id && !t.done);
            const currentMs = p.milestones.find((m) => !m.done) ?? p.milestones[p.milestones.length - 1] ?? null;
            const doneDeliverables = p.deliverables.filter((d) => d.status === 'delivered').length;
            const pulse = computeProjectDailyPulse(p.id, tasks, focusSessions, pulseDates);
            const isCollapsed = collapsedTracks[p.id] ?? (idx >= 3);

            return (
              <div
                key={p.id}
                className="rounded-[8px] p-4"
                style={{
                  background: 'var(--bg-surface)',
                  border: '1px solid var(--hairline-strong)',
                  boxShadow: 'var(--shadow-card)',
                }}
              >
                {/* Track Header */}
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="mb-1 flex flex-wrap items-center gap-2">
                      <span
                        className="font-mono-num rounded-[4px] px-1.5 py-0.5 text-[11px] font-bold text-white"
                        style={{ background: p.color }}
                      >
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedProjectId(p.id);
                          setView('projects');
                        }}
                        className="truncate text-left text-[15px] font-bold tracking-tight hover:text-[var(--accent-ink)]"
                      >
                        {p.title}
                      </button>
                      {p.stakeholder && (
                        <span
                          className="rounded-[4px] px-2 py-0.5 text-[11px] font-medium"
                          style={{ background: 'var(--bg-window)', color: 'var(--ink-secondary)' }}
                        >
                          {p.stakeholder}
                        </span>
                      )}
                      {item.stagnant && (
                        <span
                          className="font-mono-num rounded-[4px] px-1.5 py-0.5 text-[11px] font-semibold"
                          style={{ background: 'var(--warning-soft)', color: 'var(--warning)' }}
                        >
                          停滞 {item.daysSinceActivity}D
                        </span>
                      )}
                      {item.daysLeft !== null && (
                        <span
                          className="font-mono-num rounded-[4px] px-1.5 py-0.5 text-[11px] font-semibold"
                          style={{
                            background: item.daysLeft <= 5 ? 'var(--danger-soft)' : 'var(--accent-soft)',
                            color: item.daysLeft <= 5 ? 'var(--danger)' : 'var(--accent-ink)',
                          }}
                        >
                          {item.daysLeft >= 0 ? `剩 ${item.daysLeft}D` : `超 ${-item.daysLeft}D`}
                        </span>
                      )}
                    </div>

                    {p.resumeNote && (
                      <p className="truncate text-xs" style={{ color: 'var(--ink-muted)' }}>
                        现场：{p.resumeNote}
                      </p>
                    )}
                  </div>

                  {/* Native Local Workspace & Link Quick Launch */}
                  <div className="flex shrink-0 items-center gap-1.5">
                    {p.localPaths[0] && (
                      <button
                        type="button"
                        onClick={() => void handleOpenLocalPath(p.localPaths[0].path)}
                        title={`打开本地路径：${p.localPaths[0].path}`}
                        className="flex h-7 items-center gap-1 rounded-[5px] px-2 text-xs font-medium hover:bg-[var(--bg-hover)]"
                        style={{ background: 'var(--bg-window)', color: 'var(--ink-secondary)' }}
                      >
                        <FolderOpen size={12} className="shrink-0" />
                        <span className="hidden max-w-[96px] truncate sm:inline">{p.localPaths[0].label}</span>
                      </button>
                    )}
                    {p.links[0] && (
                      <button
                        type="button"
                        onClick={() => void desktopBridge.openExternal(p.links[0].url)}
                        title={`打开链接：${p.links[0].label}`}
                        className="flex h-7 items-center gap-1 rounded-[5px] px-2 text-xs font-medium hover:bg-[var(--bg-hover)]"
                        style={{ background: 'var(--bg-window)', color: 'var(--ink-secondary)' }}
                      >
                        <ExternalLink size={12} className="shrink-0" />
                        <span className="hidden max-w-[96px] truncate sm:inline">{p.links[0].label}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedProjectId(p.id);
                        setView('projects');
                      }}
                      className="flex h-7 items-center gap-1 rounded-[5px] px-2.5 text-xs font-semibold hover:bg-[var(--accent-soft)]"
                      style={{ background: 'var(--accent-soft)', color: 'var(--accent-ink)' }}
                    >
                      工作台
                      <ArrowUpRight size={12} />
                    </button>
                  </div>
                </div>

                {/* Phase Stepper + 14-day Real Effort Micro-Pixel Pulse */}
                <div
                  className="mt-3 flex flex-wrap items-center justify-between gap-3 pt-3"
                  style={{ borderTop: '1px solid var(--hairline)' }}
                >
                  <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
                    {p.milestones.map((ms, mIdx) => {
                      const isCur = currentMs?.id === ms.id && !ms.done;
                      return (
                        <button
                          key={ms.id}
                          type="button"
                          onClick={() => {
                            setSelectedProjectId(p.id);
                            setView('projects');
                          }}
                          className="flex items-center gap-1.5 rounded-[5px] px-2 py-1 text-[11.5px] font-medium transition-colors"
                          style={{
                            background: ms.done
                              ? 'var(--success-soft)'
                              : isCur
                                ? 'var(--accent-soft)'
                                : 'var(--bg-window)',
                            color: ms.done
                              ? 'var(--success)'
                              : isCur
                                ? 'var(--accent-ink)'
                                : 'var(--ink-muted)',
                          }}
                        >
                          <span className="font-mono-num font-bold">M{mIdx + 1}</span>
                          <span className="max-w-[140px] truncate">
                            {ms.title.replace(/^阶段[一二三四五六七八九十\d]+[：:]\s*/, '')}
                          </span>
                          {ms.done && <Check size={10} strokeWidth={3} />}
                        </button>
                      );
                    })}
                  </div>

                  {/* 14-Day Real Daily Effort Pixel Strip */}
                  <div className="flex shrink-0 items-center gap-2.5 text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                    <span className="font-mono-num">
                      交付 {doneDeliverables}/{p.deliverables.length}
                    </span>
                    <div className="flex items-center gap-[2px]" title="近 14 天真实投入点阵">
                      {pulse.map((cell) => (
                        <span
                          key={cell.date}
                          title={`${cell.date} · ${cell.minutes}m`}
                          className="h-2.5 w-2.5 rounded-[1.5px]"
                          style={{ background: `var(--heat-${cell.level})` }}
                        />
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setCollapsedTracks((prev) => ({ ...prev, [p.id]: !isCollapsed }))
                      }
                      className="flex items-center gap-0.5 rounded-[4px] px-1.5 py-0.5 font-mono-num hover:bg-[var(--bg-hover)]"
                      aria-label={isCollapsed ? '展开项目任务' : '收起项目任务'}
                    >
                      {isCollapsed ? <ChevronRight size={13} /> : <ChevronDown size={13} />}
                      {projTasks.length}
                    </button>
                  </div>
                </div>

                {/* Project Small Tasks Stream */}
                <AnimatePresence initial={false}>
                  {!isCollapsed && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={{ duration: 0.16 }}
                      className="mt-2.5 overflow-hidden pt-2"
                      style={{ borderTop: '1px dashed var(--hairline)' }}
                    >
                      <div className="flex flex-col gap-1">
                        {projTasks.slice(0, 4).map((t) => {
                          const ms = t.milestoneId
                            ? p.milestones.find((m) => m.id === t.milestoneId)
                            : null;
                          const isOver = t.dueDate !== null && t.dueDate < today;
                          const isActive = timer.taskId === t.id;
                          return (
                            <div
                              key={t.id}
                              className="flex items-center gap-2.5 rounded-[5px] px-2 py-1.5 transition-colors hover:bg-[var(--bg-elevated)]"
                              style={{ background: isActive ? 'var(--accent-soft)' : undefined }}
                            >
                              <button
                                type="button"
                                onClick={() => void toggleTaskDone(t.id)}
                                aria-label="标记完成"
                                className="flex h-4 w-4 shrink-0 items-center justify-center rounded-[3px] border-[1.5px]"
                                style={{
                                  borderColor: isOver ? 'var(--danger)' : 'var(--hairline-strong)',
                                  background: 'var(--bg-surface)',
                                }}
                              />
                              <button
                                type="button"
                                onClick={() => openTaskDialog({ taskId: t.id })}
                                className="min-w-0 flex-1 truncate text-left text-[13.5px] font-medium hover:text-[var(--accent-ink)]"
                              >
                                {t.title}
                              </button>
                              {ms && (
                                <span
                                  className="hidden shrink-0 rounded-[4px] px-1.5 py-0.5 text-[11px] sm:inline"
                                  style={{ background: 'var(--bg-window)', color: 'var(--ink-muted)' }}
                                >
                                  {ms.title.split(/[：:]/)[0]}
                                </span>
                              )}
                              {isOver && (
                                <span
                                  className="font-mono-num shrink-0 rounded-[4px] px-1.5 py-0.5 text-[11px] font-semibold"
                                  style={{ background: 'var(--danger-soft)', color: 'var(--danger)' }}
                                >
                                  逾期 {-daysFromToday(t.dueDate!, today)}D
                                </span>
                              )}
                              <button
                                type="button"
                                onClick={() => startFocus(t.id, 'pomodoro')}
                                className="flex h-6 shrink-0 items-center gap-1 rounded-[4px] px-2 text-[11.5px] font-medium hover:bg-[var(--accent-soft)] hover:text-[var(--accent-ink)]"
                                style={{ background: 'var(--badge-bg)', color: 'var(--ink-secondary)' }}
                              >
                                <Play size={10} />
                                专注
                              </button>
                            </div>
                          );
                        })}

                        <div className="mt-1 flex items-center justify-between px-2 pt-1 text-xs">
                          <button
                            type="button"
                            onClick={() =>
                              openTaskDialog({
                                defaultProjectId: p.id,
                                defaultMilestoneId: currentMs?.id ?? null,
                              })
                            }
                            className="flex items-center gap-1 font-medium hover:underline"
                            style={{ color: 'var(--accent-ink)' }}
                          >
                            <Plus size={12} />
                            在当前阶段新建小任务
                          </button>
                          <span className="font-mono-num text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                            累计投入 {formatHoursShort(item.totalFocusMinutes)} · 完成 {item.doneTasks}/{item.totalTasks}
                          </span>
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })}
        </div>

        {/* Right Column: Deliverable Acceptance Radar + Today Completed & Quick Win */}
        <div className="flex flex-col gap-4">
          {/* Deliverable Acceptance Radar */}
          <div
            className="rounded-[8px] p-4"
            style={{
              background: 'var(--bg-surface)',
              border: '1px solid var(--hairline-strong)',
              boxShadow: 'var(--shadow-card)',
            }}
          >
            <div className="mb-3 flex items-center justify-between">
              <h2 className="flex items-center gap-1.5 text-[13.5px] font-bold">
                <PackageCheck size={15} style={{ color: 'var(--accent)' }} />
                待交付成果与验收
              </h2>
              <span className="font-mono-num text-xs" style={{ color: 'var(--ink-muted)' }}>
                {upcomingDeliverables.length} 项进行中
              </span>
            </div>

            <div className="flex flex-col gap-2.5">
              {upcomingDeliverables.length === 0 ? (
                <div className="py-4 text-xs" style={{ color: 'var(--ink-muted)' }}>
                  所有已规划交付物均已完成交付
                </div>
              ) : (
                upcomingDeliverables.map(({ projectId, projectTitle, stakeholder, projectColor, deliverable }) => {
                  const tone = DELIVERABLE_TONE[deliverable.status];
                  return (
                    <div
                      key={deliverable.id}
                      className="rounded-[6px] p-2.5"
                      style={{ background: 'var(--bg-window)' }}
                    >
                      <div className="mb-1 flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedProjectId(projectId);
                            setView('projects');
                          }}
                          className="min-w-0 flex-1 text-left text-[13px] font-semibold leading-snug hover:text-[var(--accent-ink)]"
                        >
                          {deliverable.title}
                        </button>
                        <button
                          type="button"
                          onClick={() => void cycleDeliverableStatus(projectId, deliverable.id)}
                          title="点击切换验收状态"
                          className="shrink-0 rounded-[4px] px-2 py-0.5 text-[11px] font-semibold"
                          style={{ background: tone.bg, color: tone.fg }}
                        >
                          {DELIVERABLE_STATUS_LABEL[deliverable.status]}
                        </button>
                      </div>

                      <div className="flex items-center justify-between gap-2 text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                        <span className="flex min-w-0 items-center gap-1.5 truncate">
                          <span className="h-1.5 w-1.5 shrink-0 rounded-[1px]" style={{ background: projectColor }} />
                          <span className="truncate">{stakeholder || projectTitle}</span>
                        </span>
                        <div className="flex shrink-0 items-center gap-1.5">
                          {deliverable.localPath && (
                            <button
                              type="button"
                              onClick={() => void handleOpenLocalPath(deliverable.localPath)}
                              title={`打开本地文件：${deliverable.localPath}`}
                              className="hover:text-[var(--accent-ink)]"
                            >
                              <FolderOpen size={12} />
                            </button>
                          )}
                          {deliverable.targetDate && (
                            <span className="font-mono-num">{deliverable.targetDate.slice(5)}</span>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Today Completed Log & Quick Win Capture */}
          <div
            className="rounded-[8px] p-4"
            style={{
              background: 'var(--bg-surface)',
              border: '1px solid var(--hairline-strong)',
              boxShadow: 'var(--shadow-card)',
            }}
          >
            <div className="mb-3 flex items-center justify-between">
              <h2 className="flex items-center gap-1.5 text-[13.5px] font-bold">
                <Flag size={14} style={{ color: 'var(--accent)' }} />
                今日已推进记录
              </h2>
              <button
                onClick={() => setView('telemetry')}
                className="text-xs font-medium"
                style={{ color: 'var(--accent-ink)' }}
              >
                复盘档案
              </button>
            </div>

            <form
              onSubmit={(e) => void handleQuickWin(e)}
              className="mb-3 flex items-center gap-1.5 rounded-[6px] px-2.5 py-1.5"
              style={{ background: 'var(--bg-window)' }}
            >
              <Sparkles size={13} style={{ color: 'var(--success)' }} />
              <input
                value={quickWinText}
                onChange={(e) => setQuickWinText(e.target.value)}
                placeholder="补记刚做完的计划外产出，回车入账…"
                className="flex-1 bg-transparent text-xs outline-none"
                style={{ color: 'var(--ink-primary)' }}
              />
            </form>

            <div className="flex flex-col gap-1.5">
              {todayStats.completedToday.length === 0 ? (
                <div className="py-2 text-xs" style={{ color: 'var(--ink-muted)' }}>
                  勾选左侧任务后将自动汇总到此
                </div>
              ) : (
                todayStats.completedToday.slice(0, 5).map((t) => (
                  <div
                    key={t.id}
                    className="flex items-baseline gap-2 py-1 text-xs"
                    style={{ borderBottom: '1px solid var(--hairline)' }}
                  >
                    <span className="font-mono-num shrink-0" style={{ color: 'var(--accent-ink)' }}>
                      {t.completedAt ? formatTimeHHMM(t.completedAt) : '--:--'}
                    </span>
                    <span className="flex-1 truncate" style={{ color: 'var(--ink-secondary)' }}>
                      {t.title}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </motion.div>
  );
}
