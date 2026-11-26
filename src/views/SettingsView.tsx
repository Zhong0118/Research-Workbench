import { useMemo, useRef } from 'react';
import { motion } from 'framer-motion';
import { Download, Upload, FolderOpen, RotateCcw, Trash2, Sparkles, Monitor } from 'lucide-react';
import { MOTIF_LIST } from '../domain/motifs';
import { buildElasticStatusBarText, computeTodayStats } from '../domain/telemetry';
import type { MotionMode, SoundMode, ThemeMode } from '../domain/types';
import { desktopBridge } from '../platform/desktop';
import { useSandglassStore } from '../store/useSandglassStore';
import { buildIcsExport } from '../utils/artifactExport';
import { todayIso } from '../utils/date';
import { MotifIcon } from '../components/MotifIcon';

export function SettingsView() {
  const {
    projects,
    tasks,
    focusSessions,
    dailyReviews,
    notes,
    settings,
    timer,
    updateSettings,
    updateStatusBar,
    setSoundMode,
    importSnapshot,
    resetDemoData,
    clearAllData,
    showToast,
  } = useSandglassStore();

  const fileRef = useRef<HTMLInputElement>(null);

  const todayStats = useMemo(
    () => computeTodayStats(tasks, projects, focusSessions, settings.dailyGoalHours),
    [focusSessions, projects, settings.dailyGoalHours, tasks],
  );

  const statusPreview = useMemo(
    () => buildElasticStatusBarText(settings, timer, todayStats, projects, tasks),
    [projects, settings, tasks, timer, todayStats],
  );

  const handleExportJson = async () => {
    const payload = JSON.stringify(
      { projects, tasks, focusSessions, dailyReviews, notes, settings },
      null,
      2,
    );
    const saved = await desktopBridge.saveTextFile(`sandglass-backup-${todayIso()}.json`, payload);
    if (saved) showToast(`已导出完整备份：${saved}`);
  };

  const handleExportIcs = async () => {
    const ics = buildIcsExport(tasks);
    const saved = await desktopBridge.saveTextFile(`sandglass-schedule-${todayIso()}.ics`, ics);
    if (saved) showToast(`已导出日历文件：${saved}`);
  };

  const handleImport = async (file: File) => {
    try {
      const parsed = JSON.parse(await file.text());
      const res = await importSnapshot(parsed);
      showToast(res.ok ? '备份已恢复' : `导入失败：${res.error}`);
    } catch {
      showToast('导入失败：JSON 文件格式无效');
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.24 }}
      className="grid grid-cols-1 gap-5 xl:grid-cols-2"
    >
      {/* ==================== ELASTIC MACOS STATUS BAR BUILDER ==================== */}
      <section
        className="rounded-[var(--radius-lg)] p-5 xl:col-span-2"
        style={{ background: 'var(--bg-surface)', border: '1px solid var(--hairline-strong)', boxShadow: 'var(--shadow-card)' }}
      >
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold">
              <Monitor size={17} style={{ color: 'var(--accent)' }} />
              macOS 状态栏显示
            </h2>
            <p className="mt-0.5 text-xs" style={{ color: 'var(--ink-muted)' }}>
              自由组合顶部菜单栏显示的实时信息，勾选即同步到 macOS 状态栏；左键点击状态栏弹出快捷面板。
            </p>
          </div>
          <div
            className="num inline-flex items-center gap-2 rounded-[var(--radius-lg)] px-3.5 py-2 text-xs font-semibold"
            style={{ background: 'var(--accent-soft)', color: 'var(--accent-ink)' }}
          >
            <MotifIcon motif={settings.motif} size={14} />
            <span>{statusPreview || '（仅图标模式）'}</span>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div className="flex flex-col gap-2.5 md:col-span-2">
            {(() => {
              const sb = settings.statusBar;
              const enabledCount = [
                sb.showFocusTimer,
                sb.showTodayProgress,
                sb.showNextEvent,
                sb.showPinnedDdl,
                sb.showTodayHours,
              ].filter(Boolean).length;
              const cap = sb.density === 'icon' ? 0 : sb.density === 'compact' ? 2 : 3;
              return (
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold" style={{ color: 'var(--ink-secondary)' }}>
                    状态栏积木开关
                  </span>
                  <span
                    className="num font-semibold"
                    style={{ color: enabledCount > cap ? 'var(--warning)' : 'var(--ink-muted)' }}
                  >
                    已选 {enabledCount} 项{cap === 0 ? ' · 仅图标模式不显示文字' : ` · 当前密度展示前 ${cap} 项`}
                  </span>
                </div>
              );
            })()}
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {[
                { key: 'showFocusTimer', label: '专注倒计时与当前任务' },
                { key: 'showTodayProgress', label: '今日完成进度（例：落沙 3/7）' },
                { key: 'showNextEvent', label: '下一日程与倒计时提醒' },
                { key: 'showPinnedDdl', label: '置顶项目 DDL 倒计时' },
                { key: 'showTodayHours', label: '今日累计有效专注时长' },
              ].map((item) => {
                const checked = settings.statusBar[item.key as keyof typeof settings.statusBar] as boolean;
                return (
                  <label
                    key={item.key}
                    className="flex cursor-pointer items-center gap-2.5 rounded-[var(--radius-xl)] px-3 py-2.5 text-xs font-medium"
                    style={{ background: 'var(--bg-window)' }}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) => void updateStatusBar({ [item.key]: e.target.checked })}
                    />
                    <span>{item.label}</span>
                  </label>
                );
              })}
            </div>
          </div>

          <div className="flex flex-col gap-3">
            <div>
              <label className="mb-1.5 block text-xs font-bold" style={{ color: 'var(--ink-secondary)' }}>
                显示密度（适配刘海屏）
              </label>
              <div className="grid grid-cols-3 gap-1 rounded-[var(--radius-xl)] p-1 text-xs" style={{ background: 'var(--bg-window)' }}>
                {(
                  [
                    { key: 'standard', label: '标准' },
                    { key: 'compact', label: '紧凑' },
                    { key: 'icon', label: '仅图标' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => void updateStatusBar({ density: opt.key })}
                    className="rounded-[var(--radius-lg)] py-1.5 font-semibold transition-colors"
                    style={{
                      background: settings.statusBar.density === opt.key ? 'var(--bg-surface)' : 'transparent',
                      color: settings.statusBar.density === opt.key ? 'var(--ink-primary)' : 'var(--ink-muted)',
                      boxShadow: settings.statusBar.density === opt.key ? 'var(--shadow-card)' : 'none',
                    }}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold" style={{ color: 'var(--ink-secondary)' }}>
                状态栏置顶 DDL 项目
              </label>
              <select
                value={settings.statusBar.pinnedDdlProjectId ?? ''}
                onChange={(e) => void updateStatusBar({ pinnedDdlProjectId: e.target.value || null })}
                className="w-full rounded-[var(--radius-xl)] px-3 py-2 text-xs font-semibold outline-none"
                style={{ background: 'var(--bg-window)' }}
              >
                <option value="">自动追踪最近截止项目</option>
                {projects
                  .filter((p) => p.deadline)
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title} ({p.deadline})
                    </option>
                  ))}
              </select>
            </div>
          </div>
        </div>
      </section>

      {/* ==================== THEME & SUB-SKINS ==================== */}
      <section
        className="rounded-[var(--radius-lg)] p-5"
        style={{ background: 'var(--bg-surface)', border: '1px solid var(--hairline-strong)', boxShadow: 'var(--shadow-card)' }}
      >
        <h2 className="mb-3 flex items-center gap-2 text-base font-bold">
          <Sparkles size={17} style={{ color: 'var(--accent)' }} />
          视觉主题与外观
        </h2>

        <div className="mb-4 grid grid-cols-3 gap-2.5">
          {MOTIF_LIST.map((m) => {
            const active = settings.motif === m.key;
            return (
              <motion.button
                key={m.key}
                whileTap={{ scale: 0.96 }}
                onClick={() => void updateSettings({ motif: m.key })}
                className="flex flex-col items-start gap-1.5 rounded-[var(--radius-xl)] p-3 text-left transition-colors"
                style={{
                  background: active ? 'var(--accent-soft)' : 'var(--bg-window)',
                  outline: active ? '2px solid var(--accent)' : 'none',
                }}
              >
                <div className="flex w-full items-center justify-between">
                  <MotifIcon motif={m.key} size={18} />
                  {m.key === 'sandglass' && (
                    <span className="rounded px-1.5 py-0.5 text-[11px] font-bold" style={{ background: 'var(--bg-surface)', color: 'var(--accent-ink)' }}>
                      默认
                    </span>
                  )}
                </div>
                <div className="text-sm font-bold">{m.name}</div>
                <div className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                  {m.subtitle}
                </div>
              </motion.button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 gap-3.5 text-xs sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block font-semibold" style={{ color: 'var(--ink-secondary)' }}>
              外观模式
            </label>
            <div className="grid grid-cols-3 gap-1 rounded-[var(--radius-xl)] p-1" style={{ background: 'var(--bg-window)' }}>
              {(
                [
                  { key: 'light', label: '浅色' },
                  { key: 'dark', label: '深色' },
                  { key: 'system', label: '跟随系统' },
                ] as Array<{ key: ThemeMode; label: string }>
              ).map((opt) => (
                <button
                  key={opt.key}
                  onClick={() => void updateSettings({ themeMode: opt.key })}
                  className="rounded-[var(--radius-lg)] py-1.5 font-semibold transition-colors"
                  style={{
                    background: settings.themeMode === opt.key ? 'var(--bg-surface)' : 'transparent',
                    color: settings.themeMode === opt.key ? 'var(--ink-primary)' : 'var(--ink-muted)',
                    boxShadow: settings.themeMode === opt.key ? 'var(--shadow-card)' : 'none',
                  }}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="mb-1.5 block font-semibold" style={{ color: 'var(--ink-secondary)' }}>
              界面动效
            </label>
            <div className="grid grid-cols-3 gap-1 rounded-[var(--radius-xl)] p-1" style={{ background: 'var(--bg-window)' }}>
              {(
                [
                  { key: 'full', label: '完整' },
                  { key: 'system', label: '跟随系统' },
                  { key: 'reduce', label: '减弱' },
                ] as Array<{ key: MotionMode; label: string }>
              ).map((opt) => (
                <button
                  key={opt.key}
                  onClick={() => void updateSettings({ motion: opt.key })}
                  className="rounded-[var(--radius-lg)] py-1.5 font-semibold transition-colors"
                  style={{
                    background: settings.motion === opt.key ? 'var(--bg-surface)' : 'transparent',
                    color: settings.motion === opt.key ? 'var(--ink-primary)' : 'var(--ink-muted)',
                    boxShadow: settings.motion === opt.key ? 'var(--shadow-card)' : 'none',
                  }}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="mb-1.5 block font-semibold" style={{ color: 'var(--ink-secondary)' }}>
              默认环境白噪音
            </label>
            <div className="grid grid-cols-4 gap-1 rounded-[var(--radius-xl)] p-1" style={{ background: 'var(--bg-window)' }}>
              {(
                [
                  { key: 'off', label: '静音' },
                  { key: 'sand', label: '细沙' },
                  { key: 'rain', label: '轻雨' },
                  { key: 'deep', label: '低频' },
                ] as Array<{ key: SoundMode; label: string }>
              ).map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => void setSoundMode(opt.key)}
                  className="rounded-[var(--radius-lg)] py-1.5 font-semibold transition-colors"
                  style={{
                    background: settings.soundMode === opt.key ? 'var(--bg-surface)' : 'transparent',
                    color: settings.soundMode === opt.key ? 'var(--ink-primary)' : 'var(--ink-muted)',
                    boxShadow: settings.soundMode === opt.key ? 'var(--shadow-card)' : 'none',
                  }}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="mb-1.5 block font-semibold" style={{ color: 'var(--ink-secondary)' }}>
              每日专注目标
            </label>
            <div
              className="flex items-center justify-between rounded-[var(--radius-xl)] px-3 py-1.5"
              style={{ background: 'var(--bg-window)' }}
            >
              <button
                type="button"
                onClick={() => void updateSettings({ dailyGoalHours: Math.max(1, settings.dailyGoalHours - 1) })}
                className="flex h-6 w-6 items-center justify-center rounded-[var(--radius-md)] font-bold hover:bg-[var(--bg-surface)]"
              >
                −
              </button>
              <span className="num font-bold">{settings.dailyGoalHours} 小时 / 天</span>
              <button
                type="button"
                onClick={() => void updateSettings({ dailyGoalHours: Math.min(14, settings.dailyGoalHours + 1) })}
                className="flex h-6 w-6 items-center justify-center rounded-[var(--radius-md)] font-bold hover:bg-[var(--bg-surface)]"
              >
                +
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* ==================== DESKTOP BEHAVIOR & DATA BACKUP ==================== */}
      <section
        className="flex flex-col justify-between rounded-[var(--radius-lg)] p-5"
        style={{ background: 'var(--bg-surface)', border: '1px solid var(--hairline-strong)', boxShadow: 'var(--shadow-card)' }}
      >
        <div>
          <h2 className="mb-3 text-base font-bold">桌面驻留与本地数据</h2>
          <div className="mb-4 flex flex-col gap-2 text-xs">
            <label
              className="flex cursor-pointer items-center gap-2.5 rounded-[var(--radius-xl)] px-3 py-2.5 font-medium"
              style={{ background: 'var(--bg-window)' }}
            >
              <input
                type="checkbox"
                checked={settings.closeToTray}
                onChange={(e) => {
                  const val = e.target.checked;
                  void desktopBridge.setCloseToTray(val).then((res) => updateSettings({ closeToTray: res }));
                }}
              />
              <span>关闭主窗口时驻留 macOS 状态栏后台运行</span>
            </label>
            <label
              className="flex cursor-pointer items-center gap-2.5 rounded-[var(--radius-xl)] px-3 py-2.5 font-medium"
              style={{ background: 'var(--bg-window)' }}
            >
              <input
                type="checkbox"
                checked={settings.autoLaunch}
                onChange={(e) => {
                  const val = e.target.checked;
                  void desktopBridge.setAutoLaunch(val).then((res) => updateSettings({ autoLaunch: res }));
                }}
              />
              <span>开机自动启动并常驻顶部状态栏</span>
            </label>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => void handleExportJson()}
              className="flex h-9 items-center gap-1.5 rounded-[var(--radius-xl)] px-3.5 text-xs font-semibold"
              style={{ background: 'var(--bg-window)' }}
            >
              <Download size={14} />
              导出 JSON 备份
            </button>
            <button
              onClick={() => void handleExportIcs()}
              className="flex h-9 items-center gap-1.5 rounded-[var(--radius-xl)] px-3.5 text-xs font-semibold"
              style={{ background: 'var(--bg-window)' }}
            >
              <Download size={14} />
              导出 .ics 日历
            </button>
            <button
              onClick={() => fileRef.current?.click()}
              className="flex h-9 items-center gap-1.5 rounded-[var(--radius-xl)] px-3.5 text-xs font-semibold"
              style={{ background: 'var(--bg-window)' }}
            >
              <Upload size={14} />
              导入 JSON
            </button>
            {desktopBridge.isDesktop() && (
              <button
                onClick={() => void desktopBridge.openDataDirectory()}
                className="flex h-9 items-center gap-1.5 rounded-[var(--radius-xl)] px-3.5 text-xs font-semibold"
                style={{ background: 'var(--bg-window)' }}
              >
                <FolderOpen size={14} />
                打开 SQLite 目录
              </button>
            )}
            <input
              ref={fileRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleImport(f);
                e.target.value = '';
              }}
            />
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-2 pt-4" style={{ borderTop: '1px solid var(--hairline)' }}>
          <button
            onClick={() => void resetDemoData()}
            className="flex items-center gap-1.5 rounded-[var(--radius-lg)] px-3 py-1.5 text-xs font-semibold"
            style={{ color: 'var(--ink-secondary)' }}
          >
            <RotateCcw size={13} />
            恢复演示数据
          </button>
          <button
            onClick={() => void clearAllData()}
            className="flex items-center gap-1.5 rounded-[var(--radius-lg)] px-3 py-1.5 text-xs font-semibold"
            style={{ color: 'var(--danger)' }}
          >
            <Trash2 size={13} />
            清空数据重新开始
          </button>
        </div>
      </section>
    </motion.div>
  );
}
