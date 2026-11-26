import { useMemo, useRef, type ReactNode } from 'react';
import { motion } from 'framer-motion';
import { Check, Download, FolderOpen, RotateCcw, Trash2, Upload } from 'lucide-react';
import { MOTIF_LIST, type MotifCopy } from '../domain/motifs';
import { buildElasticStatusBarText, computeTodayStats } from '../domain/telemetry';
import type { MotionMode, SoundMode, ThemeMode } from '../domain/types';
import { desktopBridge } from '../platform/desktop';
import { useSandglassStore } from '../store/useSandglassStore';
import { buildIcsExport } from '../utils/artifactExport';
import { todayIso } from '../utils/date';
import { MotifIcon } from '../components/MotifIcon';
import { HeroScene } from '../components/hero/HeroScene';
import { useAppearance } from '../hooks/useAppearance';

/* ---------------- 小部件：分组、行、分段选择 ---------------- */
function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="py-6" style={{ borderTop: '1px solid var(--hairline)' }}>
      <div className="mb-3">
        <h2 className="sg-section-title">{title}</h2>
        {hint && (
          <p className="mt-0.5 text-xs" style={{ color: 'var(--ink-muted)' }}>
            {hint}
          </p>
        )}
      </div>
      <div className="flex flex-col">{children}</div>
    </section>
  );
}

function Row({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="sg-row flex flex-wrap items-center justify-between gap-x-6 gap-y-2 py-3">
      <div className="min-w-0">
        <div className="text-[13px]" style={{ color: 'var(--ink-primary)' }}>
          {label}
        </div>
        {hint && (
          <div className="mt-0.5 text-[11.5px]" style={{ color: 'var(--ink-muted)' }}>
            {hint}
          </div>
        )}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

function Segmented<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: Array<{ key: T; label: string }>;
  onChange: (v: T) => void;
}) {
  return (
    <div className="flex rounded-[var(--radius-md)] p-0.5 text-xs" style={{ background: 'var(--bg-window)', border: '1px solid var(--hairline)' }}>
      {options.map((opt) => {
        const on = value === opt.key;
        return (
          <button
            key={opt.key}
            type="button"
            onClick={() => onChange(opt.key)}
            aria-pressed={on}
            className="rounded-[var(--radius-sm)] px-3 py-1 font-medium transition-colors"
            style={{
              background: on ? 'var(--bg-surface)' : 'transparent',
              color: on ? 'var(--ink-primary)' : 'var(--ink-muted)',
              boxShadow: on ? 'var(--shadow-card)' : 'none',
            }}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

function Stepper({ value, unit, onChange, min, max, step = 1 }: { value: number; unit: string; onChange: (v: number) => void; min: number; max: number; step?: number }) {
  const btn = 'flex h-7 w-7 items-center justify-center rounded-[var(--radius-sm)] hover:bg-[var(--bg-hover)] disabled:opacity-35';
  return (
    <div className="flex items-center gap-1 rounded-[var(--radius-md)] p-0.5" style={{ border: '1px solid var(--hairline)' }}>
      <button type="button" className={btn} disabled={value <= min} onClick={() => onChange(Math.max(min, value - step))} aria-label="减少">
        −
      </button>
      <span className="font-mono-num min-w-[72px] text-center text-xs">
        {value} {unit}
      </span>
      <button type="button" className={btn} disabled={value >= max} onClick={() => onChange(Math.min(max, value + step))} aria-label="增加">
        +
      </button>
    </div>
  );
}

function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className="relative h-[22px] w-[38px] rounded-full transition-colors"
      style={{ background: checked ? 'var(--accent)' : 'var(--hairline-strong)' }}
    >
      <motion.span
        layout
        transition={{ duration: 0.16 }}
        className="absolute top-[3px] h-4 w-4 rounded-full"
        style={{ left: checked ? 19 : 3, background: 'var(--bg-surface)', boxShadow: '0 1px 2px rgba(0,0,0,0.2)' }}
      />
    </button>
  );
}

/* ---------------- 主题卡：卡片自身带 data-motif，就地渲染该主题的真实色板与主视觉 ---------------- */
function ThemeCard({ m, active, appearance, onPick }: { m: MotifCopy; active: boolean; appearance: 'light' | 'dark'; onPick: () => void }) {
  return (
    <button
      type="button"
      onClick={onPick}
      aria-pressed={active}
      data-motif={m.key}
      data-theme={appearance}
      className="bg-dot-grid group relative flex flex-col overflow-hidden rounded-[var(--radius-lg)] p-3 text-left transition-transform active:translate-y-[1px]"
      style={{
        color: 'var(--ink-primary)',
        border: active ? '1.5px solid var(--accent)' : '1px solid var(--hairline-strong)',
        backgroundAttachment: 'scroll',
      }}
    >
      <div className="flex items-start justify-between">
        <HeroScene
          motif={m.key}
          appearance={appearance}
          progress={0.55}
          running={false}
          reducedMotion
          className="h-[68px] w-[68px]"
        />
        {active && (
          <span className="flex h-5 w-5 items-center justify-center rounded-full" style={{ background: 'var(--accent)', color: 'var(--on-accent)' }}>
            <Check size={12} strokeWidth={3} />
          </span>
        )}
      </div>
      <div className="mt-2 flex items-center gap-1.5">
        <MotifIcon motif={m.key} size={14} className="text-[var(--accent)]" />
        <span className="sg-display text-[15px]">{m.name}</span>
        <span className="sg-label">{m.english}</span>
      </div>
      <div className="mt-1 text-[11px]" style={{ color: 'var(--ink-muted)' }}>
        {m.subtitle}
      </div>
      <div className="mt-2.5 flex items-center gap-1">
        {['var(--bg-surface)', 'var(--accent)', 'var(--proj-2)', 'var(--proj-3)', 'var(--ink-primary)'].map((c) => (
          <span key={c} className="h-3 w-3 rounded-[var(--radius-dot)]" style={{ background: c, border: '1px solid var(--hairline)' }} />
        ))}
        <span className="ml-auto rounded-[var(--radius-btn)] px-2 py-0.5 text-[10.5px] font-semibold" style={{ background: 'var(--accent)', color: 'var(--on-accent)' }}>
          开始专注
        </span>
      </div>
    </button>
  );
}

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
    setPomodoroMinutes,
    importSnapshot,
    resetDemoData,
    clearAllData,
    showToast,
  } = useSandglassStore();
  const appearance = useAppearance();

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
    const payload = JSON.stringify({ projects, tasks, focusSessions, dailyReviews, notes, settings }, null, 2);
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

  const sb = settings.statusBar;
  const enabledCount = [sb.showFocusTimer, sb.showTodayProgress, sb.showNextEvent, sb.showPinnedDdl, sb.showTodayHours].filter(Boolean).length;
  const cap = sb.density === 'icon' ? 0 : sb.density === 'compact' ? 2 : 3;
  const quietBtn =
    'flex h-8 items-center gap-1.5 rounded-[var(--radius-btn)] px-3 text-xs font-medium transition-colors hover:bg-[var(--bg-hover)]';

  return (
    <div className="mx-auto max-w-[760px] pb-10">
      {/* ==================== 主题：本页唯一 L1 ==================== */}
      <section className="pb-6 pt-1">
        <h2 className="sg-section-title">视觉主题</h2>
        <p className="mt-0.5 text-xs" style={{ color: 'var(--ink-muted)' }}>
          每套主题都有自己的色板、材质、主视觉、动效与用词；卡片里就是它在当前明暗下的样子。
        </p>
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          {MOTIF_LIST.map((m) => (
            <ThemeCard
              key={m.key}
              m={m}
              active={settings.motif === m.key}
              appearance={appearance}
              onPick={() => void updateSettings({ motif: m.key })}
            />
          ))}
        </div>
        <div className="mt-2">
          <Row label="外观" hint={settings.motif === 'meridian' ? '星轨在深色下效果最好' : undefined}>
            <Segmented<ThemeMode>
              value={settings.themeMode}
              onChange={(v) => void updateSettings({ themeMode: v })}
              options={[
                { key: 'light', label: '浅色' },
                { key: 'dark', label: '深色' },
                { key: 'system', label: '跟随系统' },
              ]}
            />
          </Row>
          <Row label="界面动效" hint="减弱后主视觉静止，页面切换只做淡入">
            <Segmented<MotionMode>
              value={settings.motion}
              onChange={(v) => void updateSettings({ motion: v })}
              options={[
                { key: 'full', label: '完整' },
                { key: 'system', label: '跟随系统' },
                { key: 'reduce', label: '减弱' },
              ]}
            />
          </Row>
        </div>
      </section>

      {/* ==================== 专注 ==================== */}
      <Section title="专注">
        <Row label="番茄时长" hint={timer.running || timer.accumulatedMs > 0 ? '进行中的一轮不受影响，下一轮生效' : undefined}>
          <Stepper value={settings.pomodoroMinutes} unit="分钟" min={5} max={120} step={5} onChange={(v) => void setPomodoroMinutes(v)} />
        </Row>
        <Row label="每日专注目标" hint="主视觉的沙量 / 水位 / 卫星亮度都按它换算">
          <Stepper
            value={settings.dailyGoalHours}
            unit="小时"
            min={1}
            max={14}
            onChange={(v) => void updateSettings({ dailyGoalHours: v })}
          />
        </Row>
        <Row label="白噪音" hint="只在计时进行中播放">
          <Segmented<SoundMode>
            value={settings.soundMode}
            onChange={(v) => void setSoundMode(v)}
            options={[
              { key: 'off', label: '静音' },
              { key: 'sand', label: '细沙' },
              { key: 'rain', label: '轻雨' },
              { key: 'deep', label: '低频' },
            ]}
          />
        </Row>
      </Section>

      {/* ==================== 状态栏 ==================== */}
      <Section title="macOS 状态栏" hint="选择菜单栏上显示什么；左键点击状态栏图标打开快捷面板。">
        <div className="mb-2 flex items-center gap-2 rounded-[var(--radius-md)] px-3 py-2 text-xs" style={{ background: 'var(--bg-surface)', border: '1px solid var(--hairline)' }}>
          <span className="sg-label">预览</span>
          <span className="font-mono-num inline-flex items-center gap-1.5" style={{ color: 'var(--ink-primary)' }}>
            <MotifIcon motif={settings.motif} size={13} />
            {statusPreview || '（仅图标）'}
          </span>
        </div>
        <Row label="显示密度" hint={cap === 0 ? '仅图标，不显示文字' : `最多显示 ${cap} 项${enabledCount > cap ? `（已选 ${enabledCount} 项，多出的按顺序省略）` : ''}`}>
          <Segmented
            value={sb.density}
            onChange={(v) => void updateStatusBar({ density: v })}
            options={[
              { key: 'standard', label: '标准' },
              { key: 'compact', label: '紧凑' },
              { key: 'icon', label: '仅图标' },
            ]}
          />
        </Row>
        {(
          [
            { key: 'showFocusTimer', label: '专注计时与当前任务' },
            { key: 'showTodayProgress', label: '今日完成进度' },
            { key: 'showNextEvent', label: '下一项日程' },
            { key: 'showPinnedDdl', label: '置顶项目截止倒计时' },
            { key: 'showTodayHours', label: '今日累计专注' },
          ] as const
        ).map((item) => (
          <Row key={item.key} label={item.label}>
            <Toggle checked={sb[item.key]} label={item.label} onChange={(v) => void updateStatusBar({ [item.key]: v })} />
          </Row>
        ))}
        {sb.showPinnedDdl && (
          <Row label="置顶哪个项目的截止日">
            <select
              value={sb.pinnedDdlProjectId ?? ''}
              onChange={(e) => void updateStatusBar({ pinnedDdlProjectId: e.target.value || null })}
              className="max-w-[260px] rounded-[var(--radius-md)] px-2.5 py-1.5 text-xs outline-none"
              style={{ background: 'var(--bg-surface)', border: '1px solid var(--hairline-strong)' }}
            >
              <option value="">自动：最近截止的项目</option>
              {projects
                .filter((p) => p.deadline && p.status !== 'done')
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title}（{p.deadline}）
                  </option>
                ))}
            </select>
          </Row>
        )}
      </Section>

      {/* ==================== 桌面与数据 ==================== */}
      <Section title="桌面与数据" hint="所有数据只保存在本机。">
        <Row label="关闭窗口后驻留状态栏" hint="计时会在后台继续">
          <Toggle
            checked={settings.closeToTray}
            label="关闭窗口后驻留状态栏"
            onChange={(v) => void desktopBridge.setCloseToTray(v).then((res) => updateSettings({ closeToTray: res }))}
          />
        </Row>
        <Row label="开机自动启动">
          <Toggle
            checked={settings.autoLaunch}
            label="开机自动启动"
            onChange={(v) => void desktopBridge.setAutoLaunch(v).then((res) => updateSettings({ autoLaunch: res }))}
          />
        </Row>
        <Row label="备份与迁移" hint="JSON 包含全部项目、任务、专注记录、笔记与设置">
          <div className="flex flex-wrap items-center gap-1">
            <button type="button" onClick={() => void handleExportJson()} className={quietBtn}>
              <Download size={13} />
              导出备份
            </button>
            <button type="button" onClick={() => fileRef.current?.click()} className={quietBtn}>
              <Upload size={13} />
              从备份恢复
            </button>
          </div>
        </Row>
        <Row label="导出日历" hint="有排期或截止日的任务导出为 .ics">
          <button type="button" onClick={() => void handleExportIcs()} className={quietBtn}>
            <Download size={13} />
            导出 .ics
          </button>
        </Row>
        {desktopBridge.isDesktop() && (
          <Row label="数据目录">
            <button type="button" onClick={() => void desktopBridge.openDataDirectory()} className={quietBtn}>
              <FolderOpen size={13} />
              在访达中打开
            </button>
          </Row>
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
      </Section>

      {/* ==================== 危险区 ==================== */}
      <section className="mt-2 rounded-[var(--radius-lg)] px-4 py-1" style={{ border: '1px solid color-mix(in srgb, var(--danger) 35%, transparent)' }}>
        <Row label="恢复演示数据" hint="用示例项目覆盖当前数据，建议先导出备份">
          <button type="button" onClick={() => void resetDemoData()} className={quietBtn} style={{ color: 'var(--ink-secondary)' }}>
            <RotateCcw size={13} />
            恢复演示
          </button>
        </Row>
        <Row label="清空全部数据" hint="删除所有项目、任务与记录，无法撤销">
          <button
            type="button"
            onClick={() => void clearAllData()}
            className="flex h-8 items-center gap-1.5 rounded-[var(--radius-btn)] px-3 text-xs font-semibold transition-colors hover:bg-[var(--danger-soft)]"
            style={{ color: 'var(--danger)' }}
          >
            <Trash2 size={13} />
            清空数据
          </button>
        </Row>
      </section>
    </div>
  );
}
