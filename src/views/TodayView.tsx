import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, LayoutGroup, motion } from 'framer-motion';
import {
  AlertCircle,
  ArrowDown,
  Check,
  ChevronDown,
  FolderOpen,
  Maximize2,
  Moon,
  Pause,
  Play,
  Plus,
  Sparkles,
  Sun,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { MOTIFS } from '../domain/motifs';
import {
  computeProjectDailyPulse,
  computeProjectHealth,
  computeTodayStats,
  computeWeeklyTelemetry,
  type ProjectHealthItem,
} from '../domain/telemetry';
import {
  DELIVERABLE_STATUS_LABEL,
  type Deliverable,
  type DeliverableStatus,
  type FocusMode,
  type Milestone,
  type Project,
  type Task,
} from '../domain/types';
import { desktopBridge } from '../platform/desktop';
import { useSandglassStore } from '../store/useSandglassStore';
import { daysFromToday, formatHoursShort, formatTimeHHMM, formatTimerMMSS, shiftIso, todayIso } from '../utils/date';
import { HeroScene } from '../components/hero/HeroScene';
import { MotifIcon } from '../components/MotifIcon';
import { PixelClock } from '../components/PixelClock';
import { PixelMeter } from '../components/PixelMeter';
import { useTimerClock } from '../hooks/useTimerClock';
import { useAppearance } from '../hooks/useAppearance';
import { useHeroData } from '../hooks/useHeroData';
import { CLOCK_ROUND, THEME_MOTION } from '../theme/motion';
import { phaseName } from '../domain/phase';

const DELIVERABLE_TONE: Record<DeliverableStatus, { bg: string; fg: string }> = {
  not_started: { bg: 'var(--badge-bg)', fg: 'var(--ink-muted)' },
  in_progress: { bg: 'var(--accent-soft)', fg: 'var(--accent-ink)' },
  review: { bg: 'var(--warning-soft)', fg: 'var(--warning)' },
  delivered: { bg: 'var(--success-soft)', fg: 'var(--success)' },
  rework: { bg: 'var(--danger-soft)', fg: 'var(--danger)' },
};

/** 临近交付的时间窗口（天） */
const NEAR_DAYS = 14;


/* ================================================================
 * 首页共享数据：意境态和推进态读取同一份，切换时数字不跳
 * ================================================================ */
function useHomeModel() {
  const tasks = useSandglassStore((s) => s.tasks);
  const projects = useSandglassStore((s) => s.projects);
  const sessions = useSandglassStore((s) => s.focusSessions);
  const settings = useSandglassStore((s) => s.settings);
  const sandBurstTick = useSandglassStore((s) => s.sandBurstTick);

  const clock = useTimerClock();
  const { timer, active: timerActive, elapsedSeconds } = clock;
  const appearance = useAppearance();
  const hero = useHeroData(timerActive ? elapsedSeconds : 0);

  const todayStats = useMemo(
    () => computeTodayStats(tasks, projects, sessions, settings.dailyGoalHours),
    [projects, sessions, settings.dailyGoalHours, tasks],
  );
  const weekly = useMemo(() => computeWeeklyTelemetry(tasks, sessions), [sessions, tasks]);
  const health = useMemo(() => computeProjectHealth(projects, tasks, sessions), [projects, sessions, tasks]);

  const focusTask: Task | null =
    (timer.taskId ? tasks.find((t) => t.id === timer.taskId) : null) ??
    tasks.find((t) => !t.done && t.isFocus) ??
    tasks.find((t) => !t.done) ??
    null;
  const focusProject: Project | null = focusTask?.projectId
    ? projects.find((p) => p.id === focusTask.projectId) ?? null
    : null;
  const focusMilestone: Milestone | null =
    focusProject && focusTask?.milestoneId
      ? focusProject.milestones.find((m) => m.id === focusTask.milestoneId) ?? null
      : null;

  const deliverables = useMemo(() => {
    const today = todayIso();
    const horizon = shiftIso(today, NEAR_DAYS);
    const list: Array<{ project: Project; deliverable: Deliverable; near: boolean }> = [];
    for (const p of projects) {
      if (p.status === 'done') continue;
      for (const d of p.deliverables) {
        if (d.status === 'delivered') continue;
        list.push({ project: p, deliverable: d, near: !!d.targetDate && d.targetDate <= horizon });
      }
    }
    list.sort((a, b) => (a.deliverable.targetDate ?? '9999').localeCompare(b.deliverable.targetDate ?? '9999'));
    const planned = projects.some((p) => p.deliverables.length > 0);
    return { list: list.slice(0, 5), nearCount: list.filter((x) => x.near).length, total: list.length, planned };
  }, [projects]);

  const liveFocusMinutes = todayStats.focusMinutes + (timerActive ? Math.floor(elapsedSeconds / 60) : 0);

  return {
    settings,
    copy: MOTIFS[settings.motif],
    motion: THEME_MOTION[settings.motif],
    appearance,
    sandBurstTick,
    clock,
    hero,
    todayStats,
    weekly,
    health,
    tasks,
    focusTask,
    focusProject,
    focusMilestone,
    deliverables,
    liveFocusMinutes,
  };
}

type HomeModel = ReturnType<typeof useHomeModel>;

/* ================================================================
 * 主视觉、计时数字、主按钮：两种形态共享 layoutId
 * ================================================================ */
function HomeHero({ m, size }: { m: HomeModel; size: number | string }) {
  const { settings, appearance, hero, clock, sandBurstTick, motion: tm, copy } = m;
  return (
    <motion.div layoutId="home-hero" transition={tm.layout} className="shrink-0" style={{ width: size, height: size }}>
      <HeroScene
        motif={settings.motif}
        appearance={appearance}
        progress={hero.progress}
        running={clock.timer.running}
        burstTick={sandBurstTick}
        satellites={hero.satellites}
        reducedMotion={settings.motion === 'reduce'}
        persistKey="home"
        className="h-full w-full"
        label={`${copy.name}主视觉：今日投入 ${Math.round(hero.progress * 100)}%`}
      />
    </motion.div>
  );
}

function HomeTimer({ m, dotSize }: { m: HomeModel; dotSize: number }) {
  return (
    <motion.div layoutId="home-timer" transition={m.motion.layout} className="shrink-0">
      <PixelClock
        value={formatTimerMMSS(m.clock.displaySeconds)}
        dotSize={dotSize}
        gap={dotSize * 0.32}
        running={m.clock.timer.running}
        round={CLOCK_ROUND[m.settings.motif]}
      />
    </motion.div>
  );
}

function usePrimaryActions(m: HomeModel) {
  const startFocus = useSandglassStore((s) => s.startFocus);
  const toggleFocusRunning = useSandglassStore((s) => s.toggleFocusRunning);
  const finishFocusSession = useSandglassStore((s) => s.finishFocusSession);
  const toggleTaskDone = useSandglassStore((s) => s.toggleTaskDone);
  const { timer, active } = m.clock;
  return {
    primaryLabel: timer.running ? '暂停' : active ? '继续' : '开始专注',
    onPrimary: () => {
      if (!active) void startFocus(m.focusTask?.id ?? null, timer.mode);
      else void toggleFocusRunning();
    },
    onDone: () => {
      if (!m.focusTask) return;
      if (active && timer.taskId === m.focusTask.id) void finishFocusSession(true);
      else void toggleTaskDone(m.focusTask.id);
    },
  };
}

function PrimaryButton({ m, large }: { m: HomeModel; large?: boolean }) {
  const { primaryLabel, onPrimary } = usePrimaryActions(m);
  const running = m.clock.timer.running;
  return (
    <motion.button
      layoutId="home-primary"
      transition={m.motion.layout}
      type="button"
      onClick={onPrimary}
      className={`px-btn-primary flex shrink-0 items-center gap-1.5 rounded-[var(--radius-btn)] font-semibold ${
        large ? 'h-10 px-5 text-[13px]' : 'h-8 px-3.5 text-xs'
      }`}
      style={{ background: 'var(--accent)' }}
    >
      {running ? <Pause size={large ? 14 : 13} /> : <Play size={large ? 14 : 13} />}
      {primaryLabel}
    </motion.button>
  );
}

function useOpenResume(project: Project | null) {
  const showToast = useSandglassStore((s) => s.showToast);
  const path = project?.localPaths[0] ?? null;
  return {
    path,
    open: async () => {
      if (!path) return;
      const res = await desktopBridge.openLocalPath(path.path);
      showToast(res.message);
    },
  };
}

/* ================================================================
 * 意境态：一个主视觉 + 一个入口，其余全部退场
 * ================================================================ */
function CalmHome({ m, onExpand }: { m: HomeModel; onExpand: () => void }) {
  const { copy, motion: tm, focusTask, focusProject, focusMilestone, settings } = m;
  const openTaskDialog = useSandglassStore((s) => s.openTaskDialog);
  const setCmdkOpen = useSandglassStore((s) => s.setCmdkOpen);
  const updateSettings = useSandglassStore((s) => s.updateSettings);
  const { onDone } = usePrimaryActions(m);
  const resume = useOpenResume(focusProject);

  return (
    <motion.div
      variants={tm.container}
      initial="hidden"
      animate="show"
      className="relative flex h-full min-h-[540px] flex-col"
    >
      <motion.div
        variants={tm.item}
        data-tauri-drag-region
        className="flex h-14 shrink-0 items-center justify-between pl-[86px] pr-6"
      >
        <div data-tauri-drag-region className="flex items-center gap-2 text-[13px] font-semibold" style={{ color: 'var(--ink-secondary)' }}>
          <MotifIcon motif={settings.motif} size={15} className="text-[var(--accent)]" />
          {copy.name}
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setCmdkOpen(true)}
            className="font-mono-num h-7 rounded-[var(--radius-sm)] px-2 text-[11px] hover:bg-[var(--bg-hover)]"
            style={{ border: '1px solid var(--hairline-strong)', color: 'var(--ink-muted)' }}
            aria-label="搜索或命令"
          >
            ⌘K
          </button>
          <button
            type="button"
            onClick={() => void updateSettings({ themeMode: m.appearance === 'dark' ? 'light' : 'dark' })}
            className="flex h-7 w-7 items-center justify-center rounded-[var(--radius-sm)] hover:bg-[var(--bg-hover)]"
            style={{ color: 'var(--ink-muted)' }}
            aria-label="切换明暗"
          >
            {m.appearance === 'dark' ? <Sun size={14} /> : <Moon size={14} />}
          </button>
          <button
            type="button"
            onClick={onExpand}
            className="flex h-7 items-center gap-1 rounded-[var(--radius-btn)] px-3 text-xs font-medium hover:bg-[var(--bg-hover)]"
            style={{ border: '1px solid var(--hairline-strong)', color: 'var(--ink-secondary)' }}
          >
            {copy.expandLabel}
            <ArrowDown size={12} />
          </button>
        </div>
      </motion.div>

      <div className="flex min-h-0 flex-1 flex-col items-center justify-center px-8 text-center">
        <HomeHero m={m} size="clamp(200px, 44vh, 360px)" />

        <motion.p variants={tm.item} className="sg-kicker mt-1 text-[13px]">
          {copy.kicker}
        </motion.p>

        <motion.button
          layoutId="home-title"
          transition={tm.layout}
          type="button"
          onClick={() => (focusTask ? openTaskDialog({ taskId: focusTask.id }) : openTaskDialog())}
          className="sg-display mt-3 max-w-[620px] text-[22px] leading-snug tracking-[-0.01em] hover:text-[var(--accent-ink)]"
          style={{ color: 'var(--ink-primary)' }}
        >
          {focusTask ? focusTask.title : '今天想推进什么？'}
        </motion.button>

        <motion.div
          variants={tm.item}
          className="mt-1.5 flex max-w-[620px] flex-wrap items-center justify-center gap-x-2.5 gap-y-1 text-[12.5px]"
          style={{ color: 'var(--ink-muted)' }}
        >
          {focusProject ? (
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-[var(--radius-dot)]" style={{ background: focusProject.color }} />
              {focusProject.title}
              {focusMilestone ? ` · ${phaseName(focusMilestone.title)}` : ''}
            </span>
          ) : (
            <span>{focusTask ? '未归属项目的任务' : '新建一个任务，或直接开始一轮自由专注'}</span>
          )}
          {resume.path && (
            <>
              <span aria-hidden>·</span>
              <span>
                停手于{' '}
                <button
                  type="button"
                  onClick={() => void resume.open()}
                  className="border-b border-dashed"
                  style={{ color: 'var(--accent-ink)', borderColor: 'currentColor' }}
                  title={resume.path.path}
                >
                  {resume.path.label}
                </button>
              </span>
            </>
          )}
        </motion.div>

        <div className="mt-5">
          <HomeTimer m={m} dotSize={7.2} />
        </div>

        <div className="mt-6 flex items-center gap-1.5">
          <PrimaryButton m={m} large />
          {focusTask && (
            <motion.button
              variants={tm.item}
              type="button"
              onClick={onDone}
              className="flex h-10 items-center gap-1 rounded-[var(--radius-btn)] px-3 text-[13px] font-medium hover:text-[var(--ink-primary)]"
              style={{ color: 'var(--ink-muted)' }}
            >
              <Check size={14} />
              完成
            </motion.button>
          )}
        </div>
      </div>

      <div className="relative flex shrink-0 justify-center gap-12 pb-7 pt-4">
        <CalmStat m={m} id="hours" value={formatHoursShort(m.liveFocusMinutes)} label={copy.statHours} />
        <CalmStat m={m} id="deliv" value={String(m.deliverables.nearCount)} label={copy.statDeliverables} />
        <CalmStat m={m} id="streak" value={`${m.weekly.streakDays} 天`} label={copy.statStreak} />
        <motion.button
          variants={tm.item}
          type="button"
          onClick={onExpand}
          className="absolute bottom-7 right-7 hidden text-[11px] md:block"
          style={{ color: 'var(--ink-muted)' }}
        >
          滚动或 ↓ 展开
        </motion.button>
      </div>
    </motion.div>
  );
}

function CalmStat({ m, id, value, label }: { m: HomeModel; id: string; value: string; label: string }) {
  return (
    <div className="flex flex-col items-center gap-0.5">
      <motion.span
        layoutId={`home-stat-${id}`}
        layout="position"
        transition={m.motion.layout}
        className="font-mono-num text-[17px]"
        style={{ color: 'var(--ink-secondary)' }}
      >
        {value}
      </motion.span>
      <motion.span variants={m.motion.item} className="sg-label">
        {label}
      </motion.span>
    </div>
  );
}

/* ================================================================
 * 推进态：主视觉缩成焦点带左侧仪表，其余模块按主题动效入场
 * ================================================================ */
function DetailHome({ m }: { m: HomeModel }) {
  const { motion: tm } = m;
  return (
    <motion.div variants={tm.container} initial="hidden" animate="show" className="flex flex-col gap-8 pb-4">
      <FocusBand m={m} />
      <div className="grid grid-cols-1 items-start gap-8 xl:grid-cols-[minmax(0,1.55fr)_minmax(300px,1fr)]">
        <TracksColumn m={m} />
        <SideColumn m={m} />
      </div>
    </motion.div>
  );
}

function FocusBand({ m }: { m: HomeModel }) {
  const { motion: tm, focusTask, focusProject, focusMilestone, clock, settings, todayStats, copy } = m;
  const openTaskDialog = useSandglassStore((s) => s.openTaskDialog);
  const openProject = useSandglassStore((s) => s.openProject);
  const setTimerMode = useSandglassStore((s) => s.setTimerMode);
  const toggleSound = useSandglassStore((s) => s.toggleSound);
  const logDistraction = useSandglassStore((s) => s.logDistraction);
  const setHyperfocusOpen = useSandglassStore((s) => s.setHyperfocusOpen);
  const { onDone } = usePrimaryActions(m);
  const resume = useOpenResume(focusProject);
  const timerActive = clock.active;

  const iconBtn =
    'flex h-8 w-8 items-center justify-center rounded-[var(--radius-btn)] transition-colors hover:bg-[var(--bg-hover)] disabled:opacity-40 disabled:hover:bg-transparent';

  return (
    <section className="sg-l1 grid grid-cols-1 items-center gap-6 px-6 py-5 lg:grid-cols-[150px_minmax(0,1fr)_248px]">
      <div className="flex justify-center">
        <HomeHero m={m} size={150} />
      </div>

      <div className="min-w-0">
        <motion.div variants={tm.item} className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            disabled={!focusProject}
            onClick={() => focusProject && openProject(focusProject.id, focusMilestone?.id ?? null)}
            className="flex min-w-0 items-center gap-1.5 text-xs enabled:hover:text-[var(--accent-ink)]"
            style={{ color: 'var(--ink-muted)' }}
          >
            <span className="h-2 w-2 shrink-0 rounded-[var(--radius-dot)]" style={{ background: focusProject?.color ?? 'var(--accent)' }} />
            <span className="truncate">
              {focusProject ? focusProject.title : '当前专注'}
              {focusMilestone ? ` / ${phaseName(focusMilestone.title)}` : ''}
            </span>
          </button>

          <div className="relative flex shrink-0 rounded-[var(--radius-md)] p-0.5 text-[11.5px]" style={{ background: 'var(--badge-bg)' }}>
            {(['pomodoro', 'stopwatch'] as FocusMode[]).map((mode) => {
              const on = clock.timer.mode === mode;
              return (
                <button
                  key={mode}
                  type="button"
                  onClick={() => void setTimerMode(mode)}
                  disabled={timerActive && !on}
                  title={timerActive && !on ? '本轮结束后可切换模式' : undefined}
                  className="relative z-10 rounded-[var(--radius-sm)] px-2.5 py-0.5 font-medium disabled:cursor-not-allowed disabled:opacity-45"
                  style={{ color: on ? 'var(--ink-primary)' : 'var(--ink-muted)' }}
                >
                  {on && (
                    <motion.span
                      layoutId="focus-mode-pill"
                      transition={{ duration: 0.16 }}
                      className="absolute inset-0 -z-10 rounded-[var(--radius-sm)]"
                      style={{ background: 'var(--bg-surface)', boxShadow: 'var(--shadow-card)' }}
                    />
                  )}
                  {mode === 'pomodoro' ? `番茄 ${settings.pomodoroMinutes}′` : '正计时'}
                </button>
              );
            })}
          </div>
        </motion.div>

        <motion.button
          layoutId="home-title"
          transition={tm.layout}
          type="button"
          onClick={() => (focusTask ? openTaskDialog({ taskId: focusTask.id }) : openTaskDialog())}
          className="sg-display mt-1.5 block max-w-full text-left text-[16px] leading-snug hover:text-[var(--accent-ink)]"
          style={{ color: 'var(--ink-primary)' }}
        >
          {focusTask ? focusTask.title : '今天想推进什么？'}
        </motion.button>

        <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-3">
          <HomeTimer m={m} dotSize={4.4} />
          <div className="flex items-center gap-1">
            <PrimaryButton m={m} />
            <motion.div variants={tm.item} className="flex items-center gap-1">
              {focusTask && (
                <button
                  type="button"
                  onClick={onDone}
                  className="flex h-8 items-center gap-1 rounded-[var(--radius-btn)] px-3 text-xs font-semibold hover:bg-[var(--bg-hover)]"
                  style={{ background: 'var(--badge-bg)', color: 'var(--ink-primary)' }}
                >
                  <Check size={13} />
                  完成
                </button>
              )}
              <button
                type="button"
                onClick={() => void toggleSound()}
                className={iconBtn}
                style={{ color: settings.soundMode !== 'off' ? 'var(--accent-ink)' : 'var(--ink-muted)' }}
                title={settings.soundMode === 'off' ? '打开白噪音' : '关闭白噪音'}
                aria-label="白噪音"
              >
                {settings.soundMode === 'off' ? <VolumeX size={14} /> : <Volume2 size={14} />}
              </button>
              <button
                type="button"
                onClick={() => void logDistraction('临时消息打断')}
                disabled={!timerActive}
                className={iconBtn}
                style={{ color: 'var(--ink-muted)' }}
                title={`记一次分心（本轮 ${clock.timer.distractions}）`}
                aria-label="记一次分心"
              >
                <AlertCircle size={14} />
              </button>
              <button
                type="button"
                onClick={() => setHyperfocusOpen(true)}
                className={iconBtn}
                style={{ color: 'var(--ink-muted)' }}
                title="全屏专注"
                aria-label="全屏专注"
              >
                <Maximize2 size={14} />
              </button>
            </motion.div>
          </div>
        </div>

        {(focusProject?.resumeNote || resume.path) && (
          <motion.p variants={tm.item} className="mt-3 truncate text-xs" style={{ color: 'var(--ink-muted)' }}>
            停手现场：{focusProject?.resumeNote || '上次的工作目录'}
            {resume.path && (
              <>
                {' · '}
                <button
                  type="button"
                  onClick={() => void resume.open()}
                  className="sg-link inline-flex items-center gap-1"
                  title={resume.path.path}
                >
                  <FolderOpen size={11} />
                  {resume.path.label}
                </button>
              </>
            )}
          </motion.p>
        )}
      </div>

      <div className="flex flex-col lg:border-l lg:pl-5" style={{ borderColor: 'var(--hairline)' }}>
        <div className="flex items-baseline justify-between">
          <motion.span variants={tm.item} className="sg-label">
            {copy.statHours}
          </motion.span>
          <motion.span
            layoutId="home-stat-hours"
            layout="position"
            transition={tm.layout}
            className="font-mono-num text-[18px]"
            style={{ color: 'var(--ink-primary)' }}
          >
            {formatHoursShort(m.liveFocusMinutes)}
          </motion.span>
        </div>
        <motion.div variants={tm.item}>
          <div className="mt-2.5">
            <PixelMeter
              blocks={20}
              height={8}
              segments={todayStats.strata.map((seg) => ({ percent: seg.percent, color: seg.color }))}
            />
          </div>
          <div className="mt-2.5 flex flex-col gap-1 text-[11.5px]" style={{ color: 'var(--ink-secondary)' }}>
            {todayStats.strata.length === 0 ? (
              <span style={{ color: 'var(--ink-muted)' }}>开始第一轮专注后，这里按项目分层</span>
            ) : (
              todayStats.strata.slice(0, 3).map((seg) => (
                <div key={seg.label} className="flex items-center justify-between gap-2">
                  <span className="inline-flex min-w-0 items-center gap-1.5">
                    <span className="h-2 w-2 shrink-0 rounded-[var(--radius-dot)]" style={{ background: seg.color }} />
                    <span className="truncate">{seg.label}</span>
                  </span>
                  <span className="font-mono-num shrink-0" style={{ color: 'var(--ink-muted)' }}>
                    {seg.percent}%
                  </span>
                </div>
              ))
            )}
          </div>
          <div className="font-mono-num mt-2 text-[11px]" style={{ color: 'var(--ink-muted)' }}>
            {copy.progressVerb} {todayStats.doneCount}/{todayStats.totalCount}
          </div>
        </motion.div>
      </div>
    </section>
  );
}

/* ---------------- 项目轨道：一张展开卡 + 其余折叠行 ---------------- */
function TracksColumn({ m }: { m: HomeModel }) {
  const { motion: tm, health, focusProject } = m;
  const setView = useSandglassStore((s) => s.setView);
  const [tagFilter, setTagFilter] = useState('全部');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const active = useMemo(
    () =>
      health
        .filter((h) => h.project.status !== 'done')
        .sort((a, b) => Number(b.project.status === 'active') - Number(a.project.status === 'active')),
    [health],
  );
  const tags = useMemo(() => ['全部', ...new Set(active.map((h) => h.project.tag).filter(Boolean))], [active]);
  const tracks = active.filter((h) => tagFilter === '全部' || h.project.tag === tagFilter);
  const openId =
    expandedId && tracks.some((t) => t.project.id === expandedId)
      ? expandedId
      : (focusProject && tracks.some((t) => t.project.id === focusProject.id) ? focusProject.id : tracks[0]?.project.id) ?? null;

  return (
    <section className="min-w-0">
      <motion.div variants={tm.item} className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1">
          <h2 className="sg-section-title mr-2">项目轨道</h2>
          {tags.length > 2 &&
            tags.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTagFilter(t)}
                className="rounded-[var(--radius-sm)] px-2 py-0.5 text-[11.5px] font-medium transition-colors"
                style={{
                  background: tagFilter === t ? 'var(--accent-soft)' : 'transparent',
                  color: tagFilter === t ? 'var(--accent-ink)' : 'var(--ink-muted)',
                }}
              >
                {t === '全部' ? t : `#${t}`}
              </button>
            ))}
        </div>
        <button type="button" onClick={() => setView('calendar')} className="sg-link">
          甘特时间轴 →
        </button>
      </motion.div>

      {tracks.length === 0 ? (
        <motion.p variants={tm.item} className="py-6 text-xs" style={{ color: 'var(--ink-muted)' }}>
          还没有进行中的项目。到「项目工作台」新建一个长期项目，它会出现在这里。
        </motion.p>
      ) : (
        <motion.div variants={tm.item} className="flex flex-col">
          {tracks.map((item) =>
            item.project.id === openId ? (
              <TrackCard key={item.project.id} m={m} item={item} />
            ) : (
              <TrackRow key={item.project.id} m={m} item={item} onExpand={() => setExpandedId(item.project.id)} />
            ),
          )}
        </motion.div>
      )}
    </section>
  );
}

function DaysChip({ item }: { item: ProjectHealthItem }) {
  if (item.stagnant) {
    return (
      <span className="sg-chip font-mono-num" style={{ background: 'var(--warning-soft)', color: 'var(--warning)' }}>
        停滞 {item.daysSinceActivity} 天
      </span>
    );
  }
  if (item.daysLeft === null) return null;
  const urgent = item.daysLeft <= 5;
  return (
    <span
      className="sg-chip font-mono-num"
      style={urgent ? { background: 'var(--danger-soft)', color: 'var(--danger)' } : undefined}
    >
      {item.daysLeft >= 0 ? `剩 ${item.daysLeft} 天` : `超期 ${-item.daysLeft} 天`}
    </span>
  );
}

function TrackCard({ m, item }: { m: HomeModel; item: ProjectHealthItem }) {
  const p = item.project;
  const tasks = m.tasks;
  const openProject = useSandglassStore((s) => s.openProject);
  const openTaskDialog = useSandglassStore((s) => s.openTaskDialog);
  const startFocus = useSandglassStore((s) => s.startFocus);
  const toggleTaskDone = useSandglassStore((s) => s.toggleTaskDone);
  const [showTasks, setShowTasks] = useState(false);

  const today = todayIso();
  const pulseDates = useMemo(() => Array.from({ length: 14 }, (_, i) => shiftIso(today, i - 13)), [today]);
  const sessions = useSandglassStore((s) => s.focusSessions);
  const realPulse = useMemo(
    () => computeProjectDailyPulse(p.id, tasks, sessions, pulseDates),
    [p.id, pulseDates, sessions, tasks],
  );

  const openTasks = tasks.filter((t) => t.projectId === p.id && !t.done);
  const currentMs = p.milestones.find((ms) => !ms.done) ?? null;
  const next =
    (currentMs ? openTasks.find((t) => t.milestoneId === currentMs.id) : null) ?? openTasks[0] ?? null;
  const delivered = p.deliverables.filter((d) => d.status === 'delivered').length;
  const timerTaskId = m.clock.timer.taskId;

  return (
    <motion.div
      layout
      transition={m.motion.layout}
      className="mb-2 rounded-[var(--radius-lg)] px-4 py-3.5"
      style={{ background: 'var(--bg-surface)', border: '1px solid var(--hairline)' }}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <button
            type="button"
            onClick={() => openProject(p.id)}
            className="inline-flex max-w-full items-center gap-2 text-left text-[14.5px] font-semibold hover:text-[var(--accent-ink)]"
          >
            <span className="h-2 w-2 shrink-0 rounded-[var(--radius-dot)]" style={{ background: p.color }} />
            <span className="truncate">{p.title}</span>
          </button>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <DaysChip item={item} />
        </div>
      </div>

      {p.milestones.length > 0 && (
        <div
          className="mt-3.5 grid gap-1"
          style={{ gridTemplateColumns: `repeat(${Math.min(p.milestones.length, 5)}, minmax(0, 1fr))` }}
        >
          {p.milestones.slice(0, 5).map((ms) => {
            const cur = currentMs?.id === ms.id;
            return (
              <button
                key={ms.id}
                type="button"
                onClick={() => openProject(p.id, ms.id)}
                className="group min-w-0 text-left text-[11px]"
                style={{ color: cur ? 'var(--ink-primary)' : 'var(--ink-muted)', fontWeight: cur ? 600 : 400 }}
                title={`${ms.title}${ms.done ? '（已完成）' : ''} · 打开该阶段任务`}
              >
                <i
                  className="mb-1.5 block h-1 rounded-[var(--radius-bar)] transition-opacity group-hover:opacity-70"
                  style={{
                    background: ms.done ? 'var(--ink-muted)' : cur ? 'var(--accent)' : 'var(--hairline-strong)',
                  }}
                />
                <span className="block truncate">{phaseName(ms.title)}</span>
              </button>
            );
          })}
        </div>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]" style={{ color: 'var(--ink-muted)' }}>
        <div className="flex items-center gap-[3px]" title="近 14 天真实投入">
          {realPulse.map((cell) => (
            <span
              key={cell.date}
              title={`${cell.date} · ${cell.minutes}m`}
              className="h-[9px] w-[9px] rounded-[var(--radius-dot)]"
              style={{ background: `var(--heat-${cell.level})` }}
            />
          ))}
        </div>
        <span className="font-mono-num">
          累计 {formatHoursShort(item.totalFocusMinutes)} · 交付 {delivered}/{p.deliverables.length}
        </span>
      </div>

      <div className="mt-3 flex items-center gap-2 pt-2.5 text-[12.5px]" style={{ borderTop: '1px solid var(--hairline)' }}>
        {next ? (
          <>
            <button
              type="button"
              onClick={() => void startFocus(next.id)}
              className="flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-[var(--radius-sm)]"
              style={{ background: 'var(--accent-soft)', color: 'var(--accent-ink)' }}
              aria-label={`专注：${next.title}`}
              title="以此任务开始专注"
            >
              <Play size={10} />
            </button>
            <button
              type="button"
              onClick={() => openTaskDialog({ taskId: next.id })}
              className="min-w-0 flex-1 truncate text-left hover:text-[var(--accent-ink)]"
            >
              <span style={{ color: 'var(--ink-muted)' }}>下一步：</span>
              {next.title}
            </button>
          </>
        ) : (
          <span className="flex-1" style={{ color: 'var(--ink-muted)' }}>
            当前阶段没有待办
          </span>
        )}
        <button
          type="button"
          onClick={() => setShowTasks((v) => !v)}
          className="font-mono-num flex shrink-0 items-center gap-0.5 rounded-[var(--radius-sm)] px-1.5 py-0.5 text-[11px] hover:bg-[var(--bg-hover)]"
          style={{ color: 'var(--ink-muted)' }}
          aria-expanded={showTasks}
        >
          {openTasks.length} 项
          <ChevronDown size={12} className={`transition-transform ${showTasks ? 'rotate-180' : ''}`} />
        </button>
      </div>

      <AnimatePresence initial={false}>
        {showTasks && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.18 }}
            className="overflow-hidden"
          >
            <div className="mt-1.5 flex flex-col">
              {openTasks.slice(0, 6).map((t) => {
                const overdue = t.dueDate !== null && t.dueDate < today;
                return (
                  <div
                    key={t.id}
                    className="group flex items-center gap-2.5 rounded-[var(--radius-sm)] px-1 py-1.5 hover:bg-[var(--bg-hover)]"
                    style={{ background: timerTaskId === t.id ? 'var(--accent-soft)' : undefined }}
                  >
                    <button
                      type="button"
                      onClick={() => void toggleTaskDone(t.id)}
                      aria-label={`完成：${t.title}`}
                      className="h-3.5 w-3.5 shrink-0 rounded-[var(--radius-sm)] border-[1.5px]"
                      style={{ borderColor: overdue ? 'var(--danger)' : 'var(--hairline-strong)' }}
                    />
                    <button
                      type="button"
                      onClick={() => openTaskDialog({ taskId: t.id })}
                      className="min-w-0 flex-1 truncate text-left text-[12.5px] hover:text-[var(--accent-ink)]"
                    >
                      {t.title}
                    </button>
                    {overdue && (
                      <span className="sg-chip font-mono-num" style={{ background: 'var(--danger-soft)', color: 'var(--danger)' }}>
                        逾期 {-daysFromToday(t.dueDate!, today)} 天
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => void startFocus(t.id)}
                      className="flex h-6 shrink-0 items-center gap-1 rounded-[var(--radius-sm)] px-2 text-[11px] opacity-0 transition-opacity hover:bg-[var(--accent-soft)] focus-visible:opacity-100 group-hover:opacity-100"
                      style={{ color: 'var(--accent-ink)' }}
                    >
                      <Play size={10} />
                      专注
                    </button>
                  </div>
                );
              })}
              <button
                type="button"
                onClick={() => openTaskDialog({ defaultProjectId: p.id, defaultMilestoneId: currentMs?.id ?? null })}
                className="sg-link mt-1 inline-flex items-center gap-1 self-start px-1"
              >
                <Plus size={12} />
                在当前阶段新建任务
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

function TrackRow({ m, item, onExpand }: { m: HomeModel; item: ProjectHealthItem; onExpand: () => void }) {
  const p = item.project;
  const currentMs = p.milestones.find((ms) => !ms.done) ?? null;
  return (
    <motion.button
      layout
      transition={m.motion.layout}
      type="button"
      onClick={onExpand}
      className="sg-row flex w-full items-center gap-2.5 px-1 py-3 text-left text-[12.5px] hover:bg-[var(--bg-hover)]"
    >
      <span className="h-2 w-2 shrink-0 rounded-[var(--radius-dot)]" style={{ background: p.color }} />
      <span className="min-w-0 flex-1 truncate">
        {p.title}
        {currentMs && (
          <span className="text-[11.5px]" style={{ color: 'var(--ink-muted)' }}>
            {' '}
            · {phaseName(currentMs.title)}
          </span>
        )}
      </span>
      <span
        className="hidden h-1 w-14 shrink-0 overflow-hidden rounded-[var(--radius-bar)] sm:block"
        style={{ background: 'var(--hairline-strong)' }}
        title={`任务完成 ${item.progressPercent}%`}
      >
        <i className="block h-full" style={{ width: `${item.progressPercent}%`, background: p.color }} />
      </span>
      <DaysChip item={item} />
    </motion.button>
  );
}

/* ---------------- 今天要做：逾期 + 今天截止 + 排在今天的任务（「每日待办」就是这张表，不是另一种东西） ---------------- */
function TodayTodo({ m }: { m: HomeModel }) {
  const tasks = useSandglassStore((s) => s.tasks);
  const projects = useSandglassStore((s) => s.projects);
  const toggleTaskDone = useSandglassStore((s) => s.toggleTaskDone);
  const openTaskDialog = useSandglassStore((s) => s.openTaskDialog);
  const tm = m.motion;
  const today = todayIso();
  const projectById = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects]);
  const list = useMemo(() => {
    const rows = tasks
      .filter((t) => !t.done && ((t.dueDate && t.dueDate <= today) || t.scheduledDate === today))
      .map((t) => {
        const overdue = !!t.dueDate && t.dueDate < today;
        const rank = overdue ? 0 : t.scheduledDate === today ? 1 : 2;
        return { t, overdue, rank };
      });
    rows.sort(
      (a, b) =>
        a.rank - b.rank ||
        (a.t.scheduledStart ?? '99:99').localeCompare(b.t.scheduledStart ?? '99:99') ||
        (a.t.dueDate ?? '').localeCompare(b.t.dueDate ?? ''),
    );
    return rows;
  }, [tasks, today]);
  const [expanded, setExpanded] = useState(false);
  const shown = expanded ? list : list.slice(0, 5);

  return (
    <div className="mb-6">
      <div className="mb-1 flex items-baseline justify-between">
        <motion.h2 variants={tm.item} className="sg-section-title flex items-baseline gap-1.5">
          今天要做
          <span className="font-mono-num text-[14px]" style={{ color: 'var(--ink-muted)' }}>
            {list.length}
          </span>
        </motion.h2>
        <motion.span variants={tm.item} className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
          逾期 · 今天截止 · 排在今天
        </motion.span>
      </div>
      <motion.div variants={tm.item}>
        {list.length === 0 ? (
          <p className="py-3 text-xs" style={{ color: 'var(--ink-muted)' }}>
            今天没有到期或排期的任务。给任务设「截止」或「排期」日期，它就会出现在这里。
          </p>
        ) : (
          shown.map(({ t, overdue }) => {
            const proj = t.projectId ? projectById.get(t.projectId) : undefined;
            const meta = overdue
              ? `逾期 ${-daysFromToday(t.dueDate!, today)} 天`
              : t.scheduledDate === today && t.scheduledStart
                ? `${t.scheduledStart}${t.scheduledEnd ? `–${t.scheduledEnd}` : ''}`
                : t.dueDate === today
                  ? '今天截止'
                  : '今天';
            return (
              <div key={t.id} className="sg-row flex items-center gap-2.5 py-2">
                <button
                  type="button"
                  onClick={() => void toggleTaskDone(t.id)}
                  aria-label={`完成任务：${t.title}`}
                  className="flex h-4 w-4 shrink-0 items-center justify-center rounded-[var(--radius-sm)] border-[1.5px] transition-colors hover:bg-[var(--accent-soft)]"
                  style={{ borderColor: overdue ? 'var(--danger)' : 'var(--hairline-strong)' }}
                />
                <button type="button" onClick={() => openTaskDialog({ taskId: t.id })} className="min-w-0 flex-1 text-left">
                  <span className="block truncate text-[12.5px] hover:text-[var(--accent-ink)]">{t.title}</span>
                  {proj && (
                    <span className="flex min-w-0 items-center gap-1 text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                      <span className="h-1.5 w-1.5 shrink-0 rounded-[var(--radius-dot)]" style={{ background: proj.color }} />
                      <span className="truncate">{proj.title}</span>
                    </span>
                  )}
                </button>
                <span
                  className="font-mono-num shrink-0 text-[11px]"
                  style={{ color: overdue ? 'var(--danger)' : 'var(--ink-muted)' }}
                >
                  {meta}
                </span>
              </div>
            );
          })
        )}
        {list.length > 5 && (
          <button type="button" onClick={() => setExpanded((v) => !v)} className="sg-link mt-1.5">
            {expanded ? '收起' : `还有 ${list.length - 5} 项 →`}
          </button>
        )}
      </motion.div>
    </div>
  );
}

/* ---------------- 右栏：今天要做 + 临近交付（L2）+ 计划外产出 / 今日完成（L3） ---------------- */
function SideColumn({ m }: { m: HomeModel }) {
  const { motion: tm, deliverables, copy, todayStats, focusProject } = m;
  const openProject = useSandglassStore((s) => s.openProject);
  const updateDeliverable = useSandglassStore((s) => s.updateDeliverable);
  const logQuickWin = useSandglassStore((s) => s.logQuickWin);
  const setView = useSandglassStore((s) => s.setView);
  const showToast = useSandglassStore((s) => s.showToast);
  const [quickWin, setQuickWin] = useState('');
  const [showDone, setShowDone] = useState(false);
  const today = todayIso();

  return (
    <section className="min-w-0">
      <TodayTodo m={m} />
      <div className="mb-1 flex items-baseline justify-between">
        <h2 className="sg-section-title flex items-baseline gap-1.5">
          <motion.span variants={tm.item}>{copy.statDeliverables}</motion.span>
          <motion.span
            layoutId="home-stat-deliv"
            layout="position"
            transition={tm.layout}
            className="font-mono-num text-[14px]"
            style={{ color: 'var(--ink-muted)' }}
          >
            {deliverables.nearCount}
          </motion.span>
        </h2>
        <motion.button variants={tm.item} type="button" onClick={() => setView('projects')} className="sg-link">
          全部 {deliverables.total} →
        </motion.button>
      </div>

      <motion.div variants={tm.item}>
        {deliverables.list.length === 0 ? (
          <p className="py-4 text-xs" style={{ color: 'var(--ink-muted)' }}>
            {deliverables.planned ? '所有已规划的交付物都已交付。' : '还没有规划交付物——在项目工作台点「新增交付物」。'}
          </p>
        ) : (
          deliverables.list.map(({ project, deliverable: d }) => {
            const tone = DELIVERABLE_TONE[d.status];
            const overdue = !!d.targetDate && d.targetDate < today;
            return (
              <div key={d.id} className="sg-row flex items-center gap-2.5 py-2.5">
                <select
                  value={d.status}
                  onChange={(e) =>
                    void updateDeliverable(project.id, d.id, { status: e.target.value as DeliverableStatus })
                  }
                  aria-label={`验收状态：${d.title}`}
                  className="shrink-0 cursor-pointer appearance-none rounded-[var(--radius-sm)] px-2 py-0.5 text-center text-[11px] font-semibold outline-none"
                  style={{ background: tone.bg, color: tone.fg }}
                >
                  {(Object.keys(DELIVERABLE_STATUS_LABEL) as DeliverableStatus[]).map((s) => (
                    <option key={s} value={s}>
                      {DELIVERABLE_STATUS_LABEL[s]}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => openProject(project.id)}
                  className="min-w-0 flex-1 text-left"
                >
                  <span className="block truncate text-[12.5px] hover:text-[var(--accent-ink)]">{d.title}</span>
                  {/* 副行永远是「项目 › 阶段」，不再用服务对象顶替项目名 */}
                  <span className="flex min-w-0 items-center gap-1 text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                    <span className="h-1.5 w-1.5 shrink-0 rounded-[var(--radius-dot)]" style={{ background: project.color }} />
                    <span className="truncate">
                      {project.title}
                      {(() => {
                        const i = project.milestones.findIndex((m) => m.id === d.milestoneId);
                        return i >= 0 ? ` › 阶段${i + 1}` : '';
                      })()}
                    </span>
                  </span>
                </button>
                {d.localPath && (
                  <button
                    type="button"
                    onClick={async () => showToast((await desktopBridge.openLocalPath(d.localPath)).message)}
                    title={`打开本地文件：${d.localPath}`}
                    className="shrink-0 hover:text-[var(--accent-ink)]"
                    style={{ color: 'var(--ink-muted)' }}
                    aria-label="打开本地文件"
                  >
                    <FolderOpen size={12} />
                  </button>
                )}
                {d.targetDate && (
                  <span
                    className="font-mono-num shrink-0 text-[11px]"
                    style={{ color: overdue ? 'var(--danger)' : 'var(--ink-muted)' }}
                  >
                    {d.targetDate.slice(5)}
                  </span>
                )}
              </div>
            );
          })
        )}
      </motion.div>

      <motion.form
        variants={tm.item}
        onSubmit={(e) => {
          e.preventDefault();
          if (!quickWin.trim()) return;
          void logQuickWin(quickWin, focusProject?.id ?? null, 20);
          setQuickWin('');
        }}
        className="mt-6 flex items-center gap-2 border-b pb-2"
        style={{ borderColor: 'var(--hairline)' }}
      >
        <Sparkles size={13} style={{ color: 'var(--ink-muted)' }} />
        <input
          value={quickWin}
          onChange={(e) => setQuickWin(e.target.value)}
          placeholder="补记一条计划外产出，回车入账"
          className="flex-1 bg-transparent text-xs outline-none placeholder:text-[var(--ink-muted)]"
          style={{ color: 'var(--ink-primary)' }}
        />
      </motion.form>

      <motion.div variants={tm.item} className="mt-2">
        <button
          type="button"
          onClick={() => setShowDone((v) => !v)}
          className="flex items-center gap-1 text-[11.5px]"
          style={{ color: 'var(--ink-muted)' }}
          aria-expanded={showDone}
        >
          <ChevronDown size={12} className={`transition-transform ${showDone ? '' : '-rotate-90'}`} />
          今日已完成 {todayStats.completedToday.length}
        </button>
        <AnimatePresence initial={false}>
          {showDone && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.18 }}
              className="overflow-hidden"
            >
              {todayStats.completedToday.length === 0 ? (
                <p className="py-2 pl-4 text-[11.5px]" style={{ color: 'var(--ink-muted)' }}>
                  完成的任务会汇总在这里
                </p>
              ) : (
                todayStats.completedToday.slice(0, 8).map((t) => (
                  <div key={t.id} className="flex items-baseline gap-2 py-1 pl-4 text-[11.5px]">
                    <span className="font-mono-num shrink-0" style={{ color: 'var(--ink-muted)' }}>
                      {t.completedAt ? formatTimeHHMM(t.completedAt) : '--:--'}
                    </span>
                    <span className="truncate" style={{ color: 'var(--ink-secondary)' }}>
                      {t.title}
                    </span>
                  </div>
                ))
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>

      <div className="mt-5 flex items-center justify-between text-[11.5px]" style={{ color: 'var(--ink-muted)' }}>
        <motion.span variants={tm.item} className="flex gap-3">
          <button type="button" onClick={() => setView('telemetry')} className="sg-link">
            复盘与档案 →
          </button>
        </motion.span>
        <span className="flex items-baseline gap-1">
          <motion.span variants={tm.item}>{copy.statStreak}</motion.span>
          <motion.span layoutId="home-stat-streak" layout="position" transition={tm.layout} className="font-mono-num">
            {m.weekly.streakDays} 天
          </motion.span>
        </span>
      </div>
    </section>
  );
}

/* ================================================================
 * 入口：两种形态 + 滚轮 / 方向键切换
 * ================================================================ */
export function TodayView() {
  const m = useHomeModel();
  const homeMode = m.settings.homeMode;
  const setHomeMode = useSandglassStore((s) => s.setHomeMode);
  const rootRef = useRef<HTMLDivElement>(null);

  const switchTo = (mode: 'calm' | 'detail') => {
    const scroller = rootRef.current?.closest('main');
    if (scroller) scroller.scrollTop = 0;
    setHomeMode(mode);
  };

  // 滚轮：意境态向下滚进入推进态；推进态在顶部停稳后继续上滚回到意境态
  useEffect(() => {
    const root = rootRef.current;
    const scroller = root?.closest('main') as HTMLElement | null;
    if (!scroller) return;
    let acc = 0;
    const lockedUntil = performance.now() + 700;
    let atTopSince = scroller.scrollTop <= 0 ? performance.now() : Infinity;
    const onScroll = () => {
      if (scroller.scrollTop <= 0) {
        if (atTopSince === Infinity) atTopSince = performance.now();
      } else {
        atTopSince = Infinity;
        acc = 0;
      }
    };
    const onWheel = (e: WheelEvent) => {
      const now = performance.now();
      if (now < lockedUntil || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      if (homeMode === 'calm') {
        if (e.deltaY > 0) {
          acc += e.deltaY;
          if (acc > 40) setHomeMode('detail');
        } else acc = 0;
        return;
      }
      if (scroller.scrollTop > 0 || now - atTopSince < 380) {
        acc = 0;
        return;
      }
      if (e.deltaY < 0) {
        acc -= e.deltaY;
        if (acc > 90) setHomeMode('calm');
      } else acc = 0;
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const el = document.activeElement;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || (el as HTMLElement).isContentEditable)) return;
      if (document.querySelector('[role="dialog"]')) return;
      if (homeMode === 'calm' && e.key === 'ArrowDown') {
        e.preventDefault();
        setHomeMode('detail');
      } else if (homeMode === 'detail' && e.key === 'ArrowUp' && scroller.scrollTop <= 0) {
        e.preventDefault();
        setHomeMode('calm');
      }
    };
    scroller.addEventListener('scroll', onScroll, { passive: true });
    scroller.addEventListener('wheel', onWheel, { passive: true });
    window.addEventListener('keydown', onKey);
    return () => {
      scroller.removeEventListener('scroll', onScroll);
      scroller.removeEventListener('wheel', onWheel);
      window.removeEventListener('keydown', onKey);
    };
  }, [homeMode, setHomeMode]);

  return (
    <div ref={rootRef} className={homeMode === 'calm' ? 'h-full' : undefined}>
      <LayoutGroup id="home">
        {homeMode === 'calm' ? <CalmHome m={m} onExpand={() => switchTo('detail')} /> : <DetailHome m={m} />}
      </LayoutGroup>
    </div>
  );
}
