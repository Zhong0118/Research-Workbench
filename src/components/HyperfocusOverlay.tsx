import { useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, Pause, Play, Volume2, VolumeX, X, AlertCircle } from 'lucide-react';
import { computeTodayStats } from '../domain/telemetry';
import type { SoundMode } from '../domain/types';
import { useSandglassStore } from '../store/useSandglassStore';
import { formatHoursShort, formatTimerMMSS } from '../utils/date';
import { AmbientEmblem } from './AmbientEmblem';
import { useTimerClock } from '../hooks/useTimerClock';
import { PixelClock } from './PixelClock';

const DISTRACTION_PRESETS = ['切微信回消息', '查资料走神', '排查环境依赖', '临时打断'];
const SOUND_OPTIONS: Array<{ key: SoundMode; label: string }> = [
  { key: 'off', label: '静音' },
  { key: 'sand', label: '细沙声' },
  { key: 'rain', label: '轻雨声' },
  { key: 'deep', label: '低频白噪' },
];

export function HyperfocusOverlay() {
  const {
    hyperfocusOpen,
    setHyperfocusOpen,
    tasks,
    projects,
    focusSessions,
    settings,
    sandBurstTick,
    toggleFocusRunning,
    finishFocusSession,
    logDistraction,
    setSoundMode,
  } = useSandglassStore();

  const { timer, displaySeconds: displaySec, active, progress } = useTimerClock();
  const focusTask = timer.taskId ? tasks.find((t) => t.id === timer.taskId) ?? null : null;
  const todayStats = computeTodayStats(tasks, projects, focusSessions, settings.dailyGoalHours);

  const emblemProgress = Math.min(0.95, Math.max(0.1, timer.mode === 'stopwatch' ? 0.2 + progress : progress));

  // Esc 退出全屏，Space 开始 / 暂停（输入框内不拦截）
  useEffect(() => {
    if (!hyperfocusOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        setHyperfocusOpen(false);
      } else if (e.key === ' ' || e.code === 'Space') {
        e.preventDefault();
        void toggleFocusRunning();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [hyperfocusOpen, setHyperfocusOpen, toggleFocusRunning]);

  return (
    <AnimatePresence>
      {hyperfocusOpen && (
        <motion.div
          key="hyperfocus-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-50 flex items-center justify-center p-6"
          style={{
            backgroundColor: '#0A0E17',
            backgroundImage: 'radial-gradient(rgba(148, 163, 184, 0.14) 1px, transparent 1px)',
            backgroundSize: '18px 18px',
            color: '#F8FAFC',
          }}
        >
          <button
            onClick={() => setHyperfocusOpen(false)}
            className="absolute right-7 top-7 flex h-9 w-9 items-center justify-center rounded-[6px] border border-white/15 text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
            aria-label="退出全屏专注"
          >
            <X size={18} />
          </button>

          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 8 }}
            transition={{ duration: 0.2 }}
            className="flex w-full max-w-2xl flex-col items-center text-center"
          >
            <div className="mb-5 rounded-[8px] border border-white/12 bg-white/[0.03] p-4">
              <AmbientEmblem
                motif={settings.motif}
                progress={emblemProgress}
                running={timer.running}
                burstTick={sandBurstTick}
                size={112}
                surface="dark"
                reducedMotion={settings.motion === 'reduce'}
              />
            </div>

            <div className="font-mono-num mb-4 flex items-center gap-2 text-xs font-medium tracking-wide text-blue-300">
              <span className="h-2 w-2 rounded-[2px] bg-blue-400" />
              <span>
                {timer.running ? 'FOCUS RUNNING' : 'FOCUS READY'}
                {todayStats.nextEvent
                  ? ` · 距 ${todayStats.nextEvent.task.scheduledStart} 还有 ${formatHoursShort(Math.max(0, todayStats.nextEvent.minutesUntil))}`
                  : ''}
              </span>
            </div>

            <div className="my-2">
              <PixelClock
                value={formatTimerMMSS(displaySec)}
                dotSize={9}
                gap={2.5}
                activeColor="#F8FAFC"
                colonColor="#60A5FA"
                inactiveColor="rgba(148, 163, 184, 0.14)"
                running={timer.running}
              />
            </div>

            <h2 className="mt-5 max-w-xl text-lg font-semibold text-slate-100">
              {focusTask ? focusTask.title : '自由专注时段'}
            </h2>

            {/* Primary Action Row */}
            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              <button
                onClick={() => void toggleFocusRunning()}
                className="flex h-10 items-center gap-2 rounded-[6px] border border-white/15 bg-white/10 px-5 text-sm font-semibold text-white transition-transform hover:bg-white/16 active:translate-y-[1px]"
              >
                {timer.running ? <Pause size={15} /> : <Play size={15} />}
                {timer.running ? '暂停计时' : active ? '继续计时' : '开始计时'}
              </button>

              <button
                onClick={() => {
                  void finishFocusSession(true);
                  setHyperfocusOpen(false);
                }}
                className="px-btn-primary flex h-10 items-center gap-2 rounded-[6px] bg-blue-600 px-6 text-sm font-semibold text-white hover:bg-blue-700"
              >
                <Check size={15} />
                完成任务
              </button>

              <button
                onClick={() => {
                  void finishFocusSession(false);
                  setHyperfocusOpen(false);
                }}
                className="flex h-10 items-center gap-2 rounded-[6px] border border-white/12 bg-white/5 px-4 text-sm font-medium text-slate-200 hover:bg-white/12"
              >
                结束并保存时长
              </button>
            </div>

            {/* Ambient Sound Synthesizer Bar */}
            <div className="mt-8 flex flex-wrap items-center justify-center gap-1.5 rounded-[8px] border border-white/10 bg-white/[0.04] px-3.5 py-2">
              <span className="mr-1.5 flex items-center gap-1.5 text-xs font-medium text-slate-300">
                {settings.soundMode === 'off' ? <VolumeX size={14} /> : <Volume2 size={14} />}
                白噪音
              </span>
              {SOUND_OPTIONS.map((opt) => (
                <button
                  key={opt.key}
                  onClick={() => void setSoundMode(opt.key)}
                  className={`rounded-[5px] px-2.5 py-1 text-xs font-semibold transition-colors ${
                    settings.soundMode === opt.key
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-300 hover:bg-white/10'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {/* Quick Distraction Logger */}
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
              <span className="font-mono-num flex items-center gap-1 text-xs text-slate-400">
                <AlertCircle size={13} />
                分心 ({timer.distractions})
              </span>
              {DISTRACTION_PRESETS.map((reason) => (
                <button
                  key={reason}
                  onClick={() => logDistraction(reason)}
                  className="rounded-[5px] border border-white/10 bg-white/[0.05] px-2.5 py-1 text-xs text-slate-200 hover:bg-white/12 active:translate-y-[1px]"
                >
                  + {reason}
                </button>
              ))}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
