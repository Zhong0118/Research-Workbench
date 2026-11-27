import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import {
  Search,
  BarChart3,
  FolderKanban,
  Calendar,
  FileText,
  Settings,
  Sun,
  Moon,
  Maximize2,
  Plus,
  ArrowUp,
} from 'lucide-react';
import { MOTIFS } from './domain/motifs';
import { THEME_MOTION } from './theme/motion';
import { computeTodayStats, computeWeeklyTelemetry } from './domain/telemetry';
import type { NavView } from './domain/types';
import { currentWindowLabel, desktopBridge } from './platform/desktop';
import { hasPendingSave, useSandglassStore } from './store/useSandglassStore';
import { soundEngine } from './utils/soundEngine';
import { formatFriendlyDate, formatHoursShort, todayIso } from './utils/date';
import { MotifIcon } from './components/MotifIcon';
import { PixelMeter } from './components/PixelMeter';
import { CompletionConfetti } from './components/CompletionConfetti';
import { HyperfocusOverlay } from './components/HyperfocusOverlay';
import { CommandPalette } from './components/CommandPalette';
import { ConfirmDialog } from './components/ConfirmDialog';
import { StatusBarPreviewPill } from './components/StatusBarPreviewPill';
import { TaskDialog } from './components/TaskDialog';
import { PopoverApp } from './components/PopoverApp';
import { useToday } from './hooks/useToday';

// 页面按需加载：状态栏弹窗窗口只需要 PopoverApp，不再下载整套工作台（看板拖拽、Markdown 等）
const VIEW_LOADERS = {
  today: () => import('./views/TodayView').then((m) => ({ default: m.TodayView })),
  telemetry: () => import('./views/TelemetryView').then((m) => ({ default: m.TelemetryView })),
  projects: () => import('./views/ProjectsView').then((m) => ({ default: m.ProjectsView })),
  calendar: () => import('./views/CalendarView').then((m) => ({ default: m.CalendarView })),
  notes: () => import('./views/NotesView').then((m) => ({ default: m.NotesView })),
  settings: () => import('./views/SettingsView').then((m) => ({ default: m.SettingsView })),
} satisfies Record<NavView, () => Promise<{ default: React.ComponentType }>>;
const TodayView = lazy(VIEW_LOADERS.today);
const TelemetryView = lazy(VIEW_LOADERS.telemetry);
const ProjectsView = lazy(VIEW_LOADERS.projects);
const CalendarView = lazy(VIEW_LOADERS.calendar);
const NotesView = lazy(VIEW_LOADERS.notes);
const SettingsView = lazy(VIEW_LOADERS.settings);
// 主窗口启动时，首页代码与本地数据并行加载，而不是等数据读完再去下载页面
if (currentWindowLabel() === 'main') void VIEW_LOADERS.today();

/**
 * 主窗口默认隐藏（tauri.conf visible:false），等数据与首屏页面都就绪、
 * 至少画出一帧后再显示，避免「加载文字 → 空白 → 页面弹入」的启动卡顿。
 */
// 标记挂在 window 上：开发热更新重新执行本模块时不会再次弹出已藏到托盘的窗口
const revealState = (typeof window !== 'undefined' ? window : {}) as { __sgMainRevealed?: boolean };
const isMainRevealed = () => !!revealState.__sgMainRevealed;
function revealMainWindow() {
  if (isMainRevealed() || currentWindowLabel() !== 'main') return;
  revealState.__sgMainRevealed = true;
  void desktopBridge.showMainWindow();
}
if (typeof window !== 'undefined') window.setTimeout(revealMainWindow, 4000); // 兜底：任何异常都不让窗口一直隐藏

const Onboarding = lazy(() => import('./components/Onboarding').then((m) => ({ default: m.Onboarding })));

function resolveTheme(mode: 'system' | 'light' | 'dark'): 'light' | 'dark' {
  if (mode === 'light' || mode === 'dark') return mode;
  if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches) {
    return 'dark';
  }
  return 'light';
}

export default function App() {
  const {
    phase,
    error,
    projects,
    tasks,
    focusSessions,
    settings,
    view,
    timer,
    toast,
    celebrateTick,
    hydrate,
    initTimer,
    flushPersist,
    setView,
    setHyperfocusOpen,
    setCmdkOpen,
    openTaskDialog,
    updateSettings,
    setHomeMode,
  } = useSandglassStore();

  const [popoverPreviewOpen, setPopoverPreviewOpen] = useState(false);

  const isPopoverWindow = useMemo(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('window') === 'popover';
  }, []);

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  // 计时器唯一事实源在 Rust（浏览器预览为内存模拟），这里只订阅变更
  useEffect(() => {
    let dispose = () => {};
    let cancelled = false;
    void initTimer().then((fn) => {
      if (cancelled) fn();
      else dispose = fn;
    });
    return () => {
      cancelled = true;
      dispose();
    };
  }, [initTimer]);

  // 窗口隐藏 / 关闭前把防抖中的修改立即落盘
  useEffect(() => {
    const flush = () => void flushPersist();
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flush();
    };
    window.addEventListener('pagehide', flush);
    window.addEventListener('blur', flush);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('pagehide', flush);
      window.removeEventListener('blur', flush);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [flushPersist]);

  // 白噪音只由主窗口播放：计时进行中且未静音时响起，其余情况停止
  useEffect(() => {
    if (isPopoverWindow) return;
    if (timer.running && settings.soundMode !== 'off') soundEngine.setMode(settings.soundMode);
    else soundEngine.stop();
  }, [isPopoverWindow, settings.soundMode, timer.running]);

  useEffect(() => {
    if (isPopoverWindow) return;
    const unlock = () => soundEngine.unlock();
    window.addEventListener('pointerdown', unlock, { once: true });
    return () => window.removeEventListener('pointerdown', unlock);
  }, [isPopoverWindow]);

  // 启动后把「关闭到托盘」设置同步给 Rust（Rust 启动时默认为 true）
  const closeToTray = settings.closeToTray;
  useEffect(() => {
    if (phase !== 'ready' || isPopoverWindow) return;
    void desktopBridge.setCloseToTray(closeToTray).catch(() => {});
  }, [closeToTray, isPopoverWindow, phase]);

  // Listen for Tauri tray menu navigation & cross-window state sync
  useEffect(() => {
    let unlistenNav = () => {};
    let unlistenSync = () => {};
    void desktopBridge.listenNavigate((route) => {
      if (route === 'hyperfocus') setHyperfocusOpen(true);
      else if (route === 'telemetry') setView('telemetry');
      else if (route === 'today') setView('today');
    }).then((fn) => {
      unlistenNav = fn;
    });
    const self = currentWindowLabel();
    void desktopBridge.listenStateSync((source) => {
      // 忽略自己发出的同步；本窗口还有未落盘修改时也不回读，避免旧快照覆盖刚输入的内容
      if (source === self || hasPendingSave()) return;
      void hydrate();
    }).then((fn) => {
      unlistenSync = fn;
    });
    return () => {
      unlistenNav();
      unlistenSync();
    };
  }, [hydrate, setHyperfocusOpen, setView]);

  // Apply theme & motif attributes to <html>
  useEffect(() => {
    const apply = () => {
      document.documentElement.dataset.theme = resolveTheme(settings.themeMode);
      document.documentElement.dataset.motif = settings.motif;
    };
    apply();
    if (settings.themeMode === 'system' && window.matchMedia) {
      const mq = window.matchMedia('(prefers-color-scheme: dark)');
      mq.addEventListener('change', apply);
      return () => mq.removeEventListener('change', apply);
    }
  }, [settings.motif, settings.themeMode]);

  useEffect(() => {
    if (isPopoverWindow) document.body.classList.add('popover-mode');
    return () => document.body.classList.remove('popover-mode');
  }, [isPopoverWindow]);

  const motif = MOTIFS[settings.motif];

  // 托盘菜单文字跟随主题（弹窗窗口不负责）
  useEffect(() => {
    if (isPopoverWindow || phase !== 'ready') return;
    void desktopBridge.setTrayLabels(MOTIFS[settings.motif].tray);
  }, [isPopoverWindow, phase, settings.motif]);
  const themeMotion = THEME_MOTION[settings.motif];
  const immersive = view === 'today' && settings.homeMode === 'calm';
  // 跨过午夜：「今天」相关的统计、状态栏文字和页面都要换到新的一天
  const today = useToday();
  const todayStats = useMemo(
    () => computeTodayStats(tasks, projects, focusSessions, settings.dailyGoalHours),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- today 变化时需要重新计算
    [focusSessions, projects, settings.dailyGoalHours, tasks, today],
  );
  const weekly = useMemo(
    () => computeWeeklyTelemetry(tasks, focusSessions),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- today 变化时需要重新计算
    [focusSessions, tasks, today],
  );
  useEffect(() => {
    if (phase === 'ready') useSandglassStore.getState().syncTrayAndBadge();
  }, [phase, today]);

  useEffect(() => {
    if (phase === 'loading' || isMainRevealed()) return;
    let cancelled = false;
    const loader = phase === 'ready' ? VIEW_LOADERS[useSandglassStore.getState().view] : null;
    void (loader ? loader() : Promise.resolve()).finally(() => {
      if (cancelled) return;
      requestAnimationFrame(() => requestAnimationFrame(revealMainWindow));
    });
    return () => {
      cancelled = true;
    };
  }, [phase]);

  if (phase === 'loading') {
    return (
      <div className="flex h-full items-center justify-center text-sm" style={{ color: 'var(--ink-muted)' }}>
        正在加载工作台…
      </div>
    );
  }

  if (phase === 'error') {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
        <h1 className="text-base font-bold">数据加载异常</h1>
        <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>{error}</p>
        <button
          onClick={() => void hydrate()}
          className="rounded-[var(--radius-md)] px-4 py-2 text-xs font-semibold text-[var(--on-accent)]"
          style={{ background: 'var(--accent)' }}
        >
          重新加载
        </button>
      </div>
    );
  }

  const reducedMotionSetting =
    settings.motion === 'reduce' ? 'always' : settings.motion === 'full' ? 'never' : 'user';

  // 主窗口与 Popover 共用的操作反馈
  const toastNode = (
    <>
      {/* Toast Feedback */}
        <AnimatePresence>
          {toast && (
            <motion.div
              initial={{ opacity: 0, y: 16, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 12, scale: 0.96 }}
              className="fixed bottom-6 left-1/2 z-[70] -translate-x-1/2 rounded-[var(--radius-md)] px-4 py-2 text-xs font-semibold"
              style={{ background: 'var(--bg-chamber)', color: 'var(--ink-on-dark)', boxShadow: 'var(--shadow-float)' }}
            >
              {toast}
            </motion.div>
          )}
        </AnimatePresence>
    </>
  );

  if (isPopoverWindow) {
    return (
      <MotionConfig reducedMotion={reducedMotionSetting}>
        <div className="h-full w-full p-1">
          <PopoverApp key={today} />
        </div>
        <CompletionConfetti tick={celebrateTick} motif={settings.motif} motion={settings.motion} />
        <ConfirmDialog />
        {toastNode}
      </MotionConfig>
    );
  }

  const navItems: Array<{
    key: NavView;
    label: string;
    icon: React.ReactNode;
    badge?: number;
  }> = [
    {
      key: 'today',
      label: '总览与推进',
      icon: <MotifIcon motif={settings.motif} size={16} />,
      badge: projects.filter((p) => p.status === 'active').length,
    },
    {
      key: 'projects',
      label: '项目工作台',
      icon: <FolderKanban size={16} />,
      badge: projects.filter((p) => p.status !== 'done').length,
    },
    {
      key: 'calendar',
      label: '甘特时间轴',
      icon: <Calendar size={16} />,
    },
    {
      key: 'telemetry',
      label: '复盘与档案',
      icon: <BarChart3 size={16} />,
    },
    {
      key: 'notes',
      label: '笔记',
      icon: <FileText size={16} />,
    },
    {
      key: 'settings',
      label: '设置',
      icon: <Settings size={16} />,
    },
  ];

  const pageMeta: Record<NavView, [string, string]> = {
    today: ['总览与推进', `${formatFriendlyDate(todayIso())} · 多项目轨道与交付主控台`],
    projects: [
      '项目工作台',
      '阶段任务看板 · 交付物验收 · 本地路径与外部链接现场',
    ],
    calendar: ['甘特时间轴', '计划阶段横条 × 真实投入点阵 · 点击阶段条直接写总结'],
    telemetry: ['复盘与档案', '专注分布、阶段性总结档案与汇报导出'],
    notes: ['笔记', 'Markdown 双栏记录与实验/文献摘录'],
    settings: ['设置', 'macOS 状态栏、主题与本地备份'],
  };

  return (
    <MotionConfig reducedMotion={reducedMotionSetting}>
      <div className="bg-dot-grid relative h-screen min-h-0 w-full overflow-hidden">
        {/* ==================== LEFT SIDEBAR ====================
         * 首页意境态时侧栏滑出、主列瞬间占满：共享元素按最终布局计算形变，侧栏只做视觉位移 */}
        <motion.aside
          initial={false}
          animate={immersive ? { x: -232, opacity: 0 } : { x: 0, opacity: 1 }}
          transition={themeMotion.layout}
          aria-hidden={immersive}
          inert={immersive}
          className="absolute inset-y-0 left-0 z-10 flex h-screen min-h-0 w-[224px] flex-col overflow-hidden px-3 pb-3.5 pt-3 select-none"
          style={{
            background: 'var(--bg-sidebar)',
            borderRight: '1px solid var(--hairline-strong)',
          }}
        >
          {/* macOS traffic light drag spacer + Studio Brand Lockup */}
          <div
            data-tauri-drag-region
            className="mb-3 flex h-8 items-center justify-end pr-1"
          >
            <div className="flex items-center gap-2">
              <MotifIcon motif={settings.motif} size={16} className="text-[var(--accent)]" />
              <span className="text-[13.5px] font-bold tracking-tight">
                {motif.name} · {motif.english}
              </span>
            </div>
          </div>

          {/* ⌘K Search Trigger */}
          <button
            onClick={() => setCmdkOpen(true)}
            className="px-btn mb-4 flex h-8.5 w-full items-center gap-2 rounded-[var(--radius-md)] px-2.5 text-xs font-medium"
            style={{
              background: 'var(--bg-surface)',
              color: 'var(--ink-muted)',
            }}
          >
            <Search size={14} />
            <span>搜索或命令</span>
            <span
              className="font-mono-num ml-auto rounded-[var(--radius-sm)] px-1.5 py-0.5 text-[11px]"
              style={{ background: 'var(--bg-window)' }}
            >
              ⌘K
            </span>
          </button>

          {/* Morph-Animated Nav List */}
          <nav className="flex flex-col gap-0.5" aria-label="主导航">
            {navItems.map((item) => {
              const active = view === item.key;
              return (
                <button
                  key={item.key}
                  data-nav={item.key}
                  onClick={() => setView(item.key)}
                  className="relative flex h-9 items-center gap-2.5 rounded-[var(--radius-md)] px-2.5 text-left text-[13.5px] font-medium transition-colors"
                  style={{
                    color: active ? 'var(--ink-primary)' : 'var(--ink-secondary)',
                    fontWeight: active ? 600 : 500,
                  }}
                >
                  {active && (
                    <motion.span
                      layoutId="sidebar-active-pill"
                      transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                      className="absolute inset-0 rounded-[var(--radius-md)]"
                      style={{
                        background: 'var(--bg-surface)',
                        border: '1px solid var(--hairline-strong)',
                        boxShadow: 'var(--shadow-card)',
                      }}
                    />
                  )}
                  <span className="relative z-10" style={{ color: active ? 'var(--accent)' : 'currentColor' }}>
                    {item.icon}
                  </span>
                  <span className="relative z-10 flex-1 truncate">{item.label}</span>
                  {item.badge !== undefined && item.badge > 0 && (
                    <span
                      className="font-mono-num relative z-10 rounded-[var(--radius-sm)] px-1.5 py-0.5 text-[11px] font-semibold"
                      style={{
                        background: active ? 'var(--accent-soft)' : 'var(--badge-bg)',
                        color: active ? 'var(--accent-ink)' : 'var(--ink-muted)',
                      }}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Sidebar Bottom: Daily Focus Progress (Segmented Pixel Blocks) */}
          <div
            className="mt-auto rounded-[var(--radius-lg)] p-3"
            style={{
              background: 'var(--bg-surface)',
              border: '1px solid var(--hairline-strong)',
              boxShadow: 'var(--shadow-card)',
            }}
          >
            <div className="mb-2 flex items-center justify-between text-xs" style={{ color: 'var(--ink-muted)' }}>
              <span>今日专注</span>
              <strong className="font-mono-num font-semibold" style={{ color: 'var(--ink-primary)' }}>
                {formatHoursShort(todayStats.focusMinutes)} / {settings.dailyGoalHours}h
              </strong>
            </div>
            <div className="mb-2">
              {(() => {
                const goalPct = Math.min(
                  100,
                  Math.round((todayStats.focusMinutes / Math.max(60, settings.dailyGoalHours * 60)) * 100),
                );
                const segs = todayStats.strata.map((seg) => ({
                  percent: (goalPct * seg.percent) / 100,
                  color: seg.color,
                }));
                return <PixelMeter blocks={16} height={7} segments={segs} />;
              })()}
            </div>
            <div className="font-mono-num flex items-center justify-between text-[11px]" style={{ color: 'var(--ink-muted)' }}>
              <span>STREAK {weekly.streakDays}D</span>
              <span>GRADE {todayStats.grade}</span>
            </div>
          </div>
        </motion.aside>

        {/* ==================== MAIN WORKSPACE COLUMN ==================== */}
        <div
          className="flex h-screen min-h-0 min-w-0 flex-col overflow-hidden"
          style={{ marginLeft: immersive ? 0 : 224 }}
        >
          {!immersive && (
          <header
            data-tauri-drag-region
            className="flex h-14 shrink-0 items-center justify-between gap-4 px-6"
          >
            <div className="flex min-w-0 items-baseline gap-3">
              <h1 className="text-lg font-bold tracking-tight">{pageMeta[view][0]}</h1>
              <span className="font-mono-num hidden truncate text-xs sm:inline" style={{ color: 'var(--ink-muted)' }}>
                {pageMeta[view][1]}
              </span>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              {/* Live Elastic Status Bar Pill（独立组件，计时刷新不牵动整棵树） */}
              <StatusBarPreviewPill
                active={popoverPreviewOpen}
                onClick={() => setPopoverPreviewOpen((v) => !v)}
                fallback={motif.name}
              />

              <button
                onClick={() =>
                  void updateSettings({
                    themeMode: resolveTheme(settings.themeMode) === 'dark' ? 'light' : 'dark',
                  })
                }
                className="px-btn flex h-8 w-8 items-center justify-center rounded-[var(--radius-md)]"
                style={{ background: 'var(--bg-surface)' }}
                aria-label="切换明暗主题"
              >
                {resolveTheme(settings.themeMode) === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
              </button>

              {view === 'today' && (
                <button
                  onClick={() => setHomeMode('calm')}
                  className="px-btn flex h-8 items-center gap-1 rounded-[var(--radius-md)] px-3 text-xs font-medium"
                  style={{ background: 'var(--bg-surface)', color: 'var(--ink-secondary)' }}
                  title="回到意境态（顶部继续上滚 / ↑）"
                >
                  {motif.calmLabel}
                  <ArrowUp size={13} />
                </button>
              )}

              {view !== 'today' && (
                <button
                  onClick={() => setHyperfocusOpen(true)}
                  className="px-btn flex h-8 items-center gap-1.5 rounded-[var(--radius-md)] px-3 text-xs font-medium"
                  style={{ background: 'var(--bg-surface)' }}
                >
                  <Maximize2 size={13} />
                  全屏专注
                </button>
              )}

              <button
                onClick={() => openTaskDialog()}
                className="px-btn flex h-8 items-center gap-1 rounded-[var(--radius-md)] px-3 text-xs font-semibold"
                style={{
                  background: 'var(--bg-surface)',
                  color: 'var(--ink-primary)',
                }}
              >
                <Plus size={14} />
                新建任务
              </button>
            </div>
          </header>
          )}

          {/* Active View Canvas */}
          <main className={immersive ? 'min-h-0 flex-1 overflow-hidden' : 'min-h-0 flex-1 overflow-y-auto px-6 pb-6 pt-1'}>
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={`${view}-${today}`}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                className={immersive ? 'h-full' : undefined}
              >
                <Suspense fallback={null}>
                  {view === 'today' && <TodayView />}
                  {view === 'telemetry' && <TelemetryView />}
                  {view === 'projects' && <ProjectsView />}
                  {view === 'calendar' && <CalendarView />}
                  {view === 'notes' && <NotesView />}
                  {view === 'settings' && <SettingsView />}
                </Suspense>
              </motion.div>
            </AnimatePresence>
          </main>
        </div>
      </div>

      {/* In-Window Popover Preview */}
      <AnimatePresence>
        {popoverPreviewOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setPopoverPreviewOpen(false)}
              className="fixed inset-0 z-40 backdrop-blur-[1px]"
              style={{ background: 'color-mix(in srgb, var(--bg-chamber) 20%, transparent)' }}
            />
            <div className="fixed right-6 top-14 z-50 h-[490px] w-[376px]">
              <PopoverApp onClosePreview={() => setPopoverPreviewOpen(false)} />
            </div>
          </>
        )}
      </AnimatePresence>

      {/* Centered Task Create / Edit Dialog */}
      <TaskDialog />

      {/* Full-Screen Focus Overlay */}
      <HyperfocusOverlay />

      {/* 首次启动引导 */}
      <AnimatePresence>
        {!settings.onboarded && (
          <Suspense fallback={null}>
            <Onboarding />
          </Suspense>
        )}
      </AnimatePresence>

      <ConfirmDialog />

      {/* ⌘K Command Palette */}
      <CommandPalette />

      {/* 点击完成一件事：从点击处喷出主题化小彩带（首页主视觉另有自己的反馈） */}
      <CompletionConfetti tick={celebrateTick} motif={settings.motif} motion={settings.motion} />

      {toastNode}
    </MotionConfig>
  );
}
