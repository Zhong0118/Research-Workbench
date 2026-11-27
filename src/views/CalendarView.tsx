import { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Plus,
  Check,
  Copy,
  FolderOpen,
  ArrowUpRight,
  PackageCheck,
  Flag,
} from 'lucide-react';
import { computeProjectDailyPulse, computeProjectHealth } from '../domain/telemetry';
import { DELIVERABLE_STATUS_LABEL, type DeliverableStatus } from '../domain/types';
import { desktopBridge } from '../platform/desktop';
import { useSandglassStore } from '../store/useSandglassStore';
import { buildProjectPhaseReportMarkdown } from '../utils/artifactExport';
import {
  daysFromToday,
  formatHoursShort,
  getWeekDates,
  shiftIso,
  todayIso,
  weekdayShort,
} from '../utils/date';
import { phaseCode, phaseName } from '../domain/phase';

export function CalendarView() {
  const {
    projects,
    tasks,
    focusSessions,
    openTaskDialog,
    toggleTaskDone,
    updateMilestone,
    updateDeliverable,
    openProject,
    showToast,
  } = useSandglassStore();

  const [viewMode, setViewMode] = useState<'gantt' | 'week'>('gantt');
  const [spanDays, setSpanDays] = useState<28 | 42 | 56>(28);
  const [windowStart, setWindowStart] = useState(() => shiftIso(todayIso(), -10));
  const [expandedProjects, setExpandedProjects] = useState<Record<string, boolean>>({});
  const [showDone, setShowDone] = useState(false);
  const [inspectedStage, setInspectedStage] = useState<{
    projectId: string;
    milestoneId: string;
  } | null>(() => {
    const firstProj = projects.find((p) => p.status === 'active' && p.milestones.length > 0);
    const activeMs = firstProj?.milestones.find((m) => !m.done) ?? firstProj?.milestones[0];
    return firstProj && activeMs ? { projectId: firstProj.id, milestoneId: activeMs.id } : null;
  });

  const today = todayIso();
  const allHealth = useMemo(
    () => computeProjectHealth(projects, tasks, focusSessions),
    [focusSessions, projects, tasks],
  );
  const doneCount = allHealth.filter((h) => h.project.status === 'done').length;
  const healthList = showDone ? allHealth : allHealth.filter((h) => h.project.status !== 'done');

  const ganttDates = useMemo(
    () => Array.from({ length: spanDays }, (_, i) => shiftIso(windowStart, i)),
    [spanDays, windowStart],
  );

  const todayOffset = daysFromToday(today, windowStart);
  const todayPercent = ((todayOffset + 0.5) / spanDays) * 100;

  const weekDates = useMemo(() => getWeekDates(today), [today]);

  const calcBarGeometry = (startIso: string, endIso: string) => {
    const startIdx = daysFromToday(startIso, windowStart);
    const endIdx = daysFromToday(endIso, windowStart);
    const clampedStart = Math.max(0, startIdx);
    const clampedEnd = Math.min(spanDays - 1, Math.max(startIdx, endIdx));
    if (endIdx < 0 || startIdx >= spanDays) return null;
    const leftPct = (clampedStart / spanDays) * 100;
    const widthPct = Math.max((1 / spanDays) * 100, ((clampedEnd - clampedStart + 1) / spanDays) * 100);
    return { leftPct, widthPct };
  };

  const inspectedProject = inspectedStage
    ? projects.find((p) => p.id === inspectedStage.projectId) ?? null
    : null;
  const inspectedMilestone =
    inspectedProject && inspectedStage
      ? inspectedProject.milestones.find((m) => m.id === inspectedStage.milestoneId) ?? null
      : null;

  const handleCopyStageReport = async () => {
    if (!inspectedProject || !inspectedMilestone) return;
    const md = buildProjectPhaseReportMarkdown(
      inspectedProject,
      tasks,
      focusSessions,
      inspectedMilestone.id,
    );
    try {
      await navigator.clipboard.writeText(md);
      showToast('已复制该阶段汇报 Markdown');
    } catch {
      const saved = await desktopBridge.saveTextFile(`stage-${inspectedMilestone.id}.md`, md);
      if (saved) showToast(`已导出阶段汇报：${saved}`);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18 }}
      className="flex flex-col gap-4"
    >
      {/* ==================== TOP TOOLBAR ==================== */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          {viewMode === 'gantt' && (
            <>
              <button
                onClick={() => setWindowStart(shiftIso(windowStart, -7))}
                className="px-btn flex h-8 w-8 items-center justify-center rounded-[var(--radius-md)]"
                style={{ background: 'var(--bg-surface)' }}
                aria-label="向前一周"
              >
                <ChevronLeft size={15} />
              </button>
              <button
                onClick={() => setWindowStart(shiftIso(today, -10))}
                className="px-btn h-8 rounded-[var(--radius-md)] px-3 text-xs font-semibold"
                style={{ background: 'var(--bg-surface)' }}
              >
                定位今天
              </button>
              <button
                onClick={() => setWindowStart(shiftIso(windowStart, 7))}
                className="px-btn flex h-8 w-8 items-center justify-center rounded-[var(--radius-md)]"
                style={{ background: 'var(--bg-surface)' }}
                aria-label="向后一周"
              >
                <ChevronRight size={15} />
              </button>
              <span className="font-mono-num ml-1 text-xs font-semibold" style={{ color: 'var(--ink-secondary)' }}>
                {ganttDates[0]} ~ {ganttDates[ganttDates.length - 1]}
              </span>
              {doneCount > 0 && (
                <label className="ml-3 flex cursor-pointer items-center gap-1.5 text-xs" style={{ color: 'var(--ink-muted)' }}>
                  <input type="checkbox" checked={showDone} onChange={(e) => setShowDone(e.target.checked)} />
                  显示已完成项目 {doneCount}
                </label>
              )}
            </>
          )}
        </div>

        <div className="flex items-center gap-2">
          {viewMode === 'gantt' && (
            <div className="flex rounded-[var(--radius-md)] p-0.5 text-xs" style={{ background: 'var(--bg-sidebar)' }}>
              {([28, 42, 56] as const).map((days) => (
                <button
                  key={days}
                  type="button"
                  onClick={() => setSpanDays(days)}
                  className="font-mono-num rounded-[var(--radius-sm)] px-2.5 py-1 font-semibold"
                  style={{
                    background: spanDays === days ? 'var(--bg-surface)' : 'transparent',
                    color: spanDays === days ? 'var(--ink-primary)' : 'var(--ink-muted)',
                  }}
                >
                  {days / 7} 周
                </button>
              ))}
            </div>
          )}

          <div className="relative flex rounded-[var(--radius-md)] p-0.5 text-xs" style={{ background: 'var(--bg-sidebar)' }}>
            {(
              [
                { key: 'gantt', label: '双层甘特时间轴' },
                { key: 'week', label: '本周排期' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setViewMode(tab.key)}
                className="relative z-10 rounded-[var(--radius-sm)] px-3 py-1 font-semibold"
                style={{ color: viewMode === tab.key ? 'var(--ink-primary)' : 'var(--ink-muted)' }}
              >
                {viewMode === tab.key && (
                  <motion.span
                    layoutId="timeline-mode-pill"
                    transition={{ duration: 0.15 }}
                    className="absolute inset-0 -z-10 rounded-[var(--radius-sm)]"
                    style={{ background: 'var(--bg-surface)', boxShadow: 'var(--shadow-card)' }}
                  />
                )}
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* ==================== VIEW 1: DUAL-LAYER GANTT + REAL EFFORT PULSE ==================== */}
      {viewMode === 'gantt' ? (
        <>
          <div
            className="overflow-x-auto rounded-[var(--radius-lg)]"
            style={{
              background: 'var(--bg-surface)',
              border: '1px solid var(--hairline-strong)',
              boxShadow: 'var(--shadow-card)',
            }}
          >
            <div className="min-w-[820px]">
              {/* Calendar Header Row */}
              <div
                className="grid items-center px-4 py-2.5 text-xs"
                style={{
                  gridTemplateColumns: '248px minmax(0, 1fr)',
                  borderBottom: '1px solid var(--hairline-strong)',
                  background: 'var(--bg-elevated)',
                }}
              >
                <div className="sg-label" title="每个项目上方是计划横条，下方点阵是每天真实投入">
                  项目 · 阶段 — 计划 / 实际投入
                </div>
                <div
                  className="font-mono-num grid text-[11px]"
                  style={{
                    gridTemplateColumns: `repeat(${spanDays / 7}, minmax(0, 1fr))`,
                    color: 'var(--ink-muted)',
                  }}
                >
                  {Array.from({ length: spanDays / 7 }, (_, wIdx) => {
                    const startD = ganttDates[wIdx * 7];
                    return (
                      <div
                        key={startD}
                        className="pl-1.5 font-semibold"
                        style={{ borderLeft: '1px solid var(--hairline)' }}
                      >
                        {startD.slice(5)}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Project + Milestone Rows */}
              <div className="relative">
                {healthList.map((item) => {
                  const p = item.project;
                  const isExpanded = expandedProjects[p.id] ?? true;
                  const projEnd = p.deadline ?? shiftIso(p.startDate, 21);
                  const projBar = calcBarGeometry(p.startDate, projEnd);
                  const dailyPulse = computeProjectDailyPulse(p.id, tasks, focusSessions, ganttDates);

                  return (
                    <div
                      key={p.id}
                      // 每个项目一整组共用项目色：左侧色脊 + 极淡底色，阶段条与投入点阵也用项目色
                      style={{
                        borderBottom: '1px solid var(--hairline-strong)',
                        boxShadow: `inset 3px 0 0 ${p.color}`,
                      }}
                    >
                      {/* Project Summary Track + Real Effort Micro-Pixel Pulse */}
                      <div
                        className="grid items-center px-4 py-3"
                        style={{
                          gridTemplateColumns: '248px minmax(0, 1fr)',
                          background: `color-mix(in srgb, ${p.color} 7%, transparent)`,
                        }}
                      >
                        <div className="min-w-0 pr-3">
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedProjects((prev) => ({ ...prev, [p.id]: !isExpanded }))
                              }
                              className="rounded p-0.5 hover:bg-[var(--bg-hover)]"
                              style={{ color: 'var(--ink-muted)' }}
                              aria-label={isExpanded ? '折叠阶段' : '展开阶段'}
                            >
                              {isExpanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                            </button>
                            <span
                              className="h-2 w-2 shrink-0 rounded-[var(--radius-dot)]"
                              style={{ background: p.color }}
                            />
                            <button
                              type="button"
                              onClick={() => openProject(p.id)}
                              className="truncate text-left text-[13px] font-semibold hover:text-[var(--accent-ink)]"
                            >
                              {p.title}
                            </button>
                          </div>
                          <div className="font-mono-num mt-0.5 pl-6 text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                            #{p.tag} · {item.progressPercent}% · {formatHoursShort(item.totalFocusMinutes)}
                          </div>
                        </div>

                        {/* Right Dual-Layer Timeline Track */}
                        <div className="relative flex flex-col gap-1.5 py-0.5">
                          {/* Week Gridlines */}
                          <div
                            className="pointer-events-none absolute inset-0 grid"
                            style={{ gridTemplateColumns: `repeat(${spanDays / 7}, minmax(0, 1fr))` }}
                          >
                            {Array.from({ length: spanDays / 7 }, (_, i) => (
                              <div key={i} style={{ borderLeft: '1px dashed var(--hairline)' }} />
                            ))}
                          </div>

                          {/* Today Vertical Line */}
                          {todayOffset >= 0 && todayOffset < spanDays && (
                            <div
                              className="pointer-events-none absolute inset-y-0 z-10 w-[1.5px]"
                              style={{ left: `${todayPercent}%`, background: 'var(--accent)' }}
                            />
                          )}

                          {/* Upper Layer: Overall Planned Project Span */}
                          <div className="relative h-5 w-full">
                            {projBar && (
                              <div
                                className="absolute top-0.5 flex h-4 items-center overflow-hidden rounded-[var(--radius-sm)]"
                                style={{
                                  left: `${projBar.leftPct}%`,
                                  width: `${projBar.widthPct}%`,
                                  background: `color-mix(in srgb, ${p.color} 12%, var(--bg-surface))`,
                                  border: `1px solid ${p.color}`,
                                }}
                              >
                                <div
                                  className="h-full"
                                  style={{ width: `${item.progressPercent}%`, background: p.color, opacity: 0.5 }}
                                />
                                <span
                                  className="font-mono-num absolute right-1.5 text-[11px] font-bold"
                                  style={{ color: 'var(--ink-primary)' }}
                                >
                                  {p.deadline ? `DDL ${p.deadline.slice(5)}` : ''}
                                </span>
                              </div>
                            )}
                          </div>

                          {/* Lower Layer: Real Daily Effort Micro-Pixel Pulse */}
                          <div
                            className="relative z-10 grid gap-[2px]"
                            style={{ gridTemplateColumns: `repeat(${spanDays}, minmax(0, 1fr))` }}
                            title="下方点阵反映每日真实投入时长"
                          >
                            {dailyPulse.map((cell) => (
                              <span
                                key={cell.date}
                                title={`${p.title} · ${cell.date} · 专注 ${cell.minutes}m / 完成 ${cell.completed} 项`}
                                className="block h-2 rounded-[var(--radius-dot)]"
                                style={{
                                  background:
                                    cell.level === 0
                                      ? 'var(--heat-0)'
                                      : `color-mix(in srgb, ${p.color} ${[0, 32, 55, 78, 100][cell.level]}%, transparent)`,
                                }}
                              />
                            ))}
                          </div>
                        </div>
                      </div>

                      {/* Expanded Milestone Sub-Rows */}
                      {isExpanded &&
                        p.milestones.map((ms, mIdx) => {
                          const bar = calcBarGeometry(ms.startDate, ms.date);
                          const msTasks = tasks.filter((t) => t.milestoneId === ms.id);
                          const msDone = msTasks.filter((t) => t.done).length;
                          const msPct = ms.done
                            ? 100
                            : msTasks.length === 0
                              ? 0
                              : Math.round((msDone / msTasks.length) * 100);
                          const isSelected =
                            inspectedStage?.projectId === p.id &&
                            inspectedStage?.milestoneId === ms.id;

                          return (
                            <div
                              key={ms.id}
                              onClick={() =>
                                setInspectedStage({ projectId: p.id, milestoneId: ms.id })
                              }
                              className="grid cursor-pointer items-center px-4 py-2 transition-colors hover:bg-[var(--bg-elevated)]"
                              style={{
                                gridTemplateColumns: '248px minmax(0, 1fr)',
                                background: isSelected ? `color-mix(in srgb, ${p.color} 12%, transparent)` : undefined,
                                borderTop: '1px solid var(--hairline)',
                              }}
                            >
                              <div className="flex min-w-0 items-center gap-1.5 pl-6 pr-3 text-xs">
                                <span
                                  className="font-mono-num flex shrink-0 items-center gap-0.5 font-bold"
                                  style={{ color: p.color }}
                                >
                                  {ms.done ? <Check size={11} strokeWidth={3} /> : <Flag size={10} strokeWidth={2.5} />}
                                  {phaseCode(mIdx)}
                                </span>
                                <span className="truncate font-medium" style={{ color: 'var(--ink-secondary)' }}>
                                  {phaseName(ms.title)}
                                </span>
                                {ms.summary && (
                                  <span
                                    title="已写阶段性总结"
                                    className="h-1.5 w-1.5 shrink-0 rounded-[var(--radius-dot)]"
                                    style={{ background: 'var(--success)' }}
                                  />
                                )}
                              </div>

                              <div className="relative h-6 w-full">
                                <div
                                  className="pointer-events-none absolute inset-0 grid"
                                  style={{ gridTemplateColumns: `repeat(${spanDays / 7}, minmax(0, 1fr))` }}
                                >
                                  {Array.from({ length: spanDays / 7 }, (_, i) => (
                                    <div key={i} style={{ borderLeft: '1px dashed var(--hairline)' }} />
                                  ))}
                                </div>
                                {todayOffset >= 0 && todayOffset < spanDays && (
                                  <div
                                    className="pointer-events-none absolute inset-y-0 z-10 w-[1.5px]"
                                    style={{ left: `${todayPercent}%`, background: 'var(--accent)' }}
                                  />
                                )}
                                {bar && (
                                  <div
                                    className="absolute top-0.5 flex h-5 items-center overflow-hidden rounded-[var(--radius-sm)] px-2 text-[11px] font-semibold"
                                    style={{
                                      left: `${bar.leftPct}%`,
                                      width: `${bar.widthPct}%`,
                                      background: ms.done
                                        ? `color-mix(in srgb, ${p.color} 30%, var(--bg-surface))`
                                        : `color-mix(in srgb, ${p.color} 10%, var(--bg-surface))`,
                                      border: `${isSelected ? 2 : 1}px solid ${p.color}`,
                                      borderStyle: ms.done || isSelected ? 'solid' : 'dashed',
                                      color: 'var(--ink-primary)',
                                    }}
                                  >
                                    <div
                                      className="pointer-events-none absolute inset-y-0 left-0"
                                      style={{
                                        width: `${msPct}%`,
                                        background: p.color,
                                        opacity: ms.done ? 0 : 0.3,
                                      }}
                                    />
                                    <span className="relative z-10 truncate">
                                      {ms.startDate.slice(5)}–{ms.date.slice(5)} · {msDone}/{msTasks.length}
                                    </span>
                                  </div>
                                )}
                              </div>
                            </div>
                          );
                        })}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* ==================== BOTTOM STAGE INSPECTOR DOCK ==================== */}
          <AnimatePresence>
            {inspectedProject && inspectedMilestone && (
              <motion.section
                key={inspectedMilestone.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 6 }}
                transition={{ duration: 0.16 }}
                className="sg-l2 pt-2"
                aria-label="阶段检查"
              >
                <div className="mb-3.5 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className="h-2.5 w-2.5 rounded-[var(--radius-dot)]"
                      style={{ background: inspectedProject.color }}
                    />
                    <strong className="sg-section-title">
                      {inspectedProject.title} · {inspectedMilestone.title}
                    </strong>
                    <span className="font-mono-num text-xs" style={{ color: 'var(--ink-muted)' }}>
                      {inspectedMilestone.startDate} ~ {inspectedMilestone.date}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {inspectedProject.localPaths[0] && (
                      <button
                        type="button"
                        onClick={() =>
                          void desktopBridge
                            .openLocalPath(inspectedProject.localPaths[0].path)
                            .then((r) => showToast(r.message))
                        }
                        className="flex h-7 items-center gap-1 rounded-[var(--radius-sm)] px-2.5 text-xs font-medium hover:bg-[var(--bg-hover)]"
                        style={{ background: 'var(--badge-bg)', color: 'var(--ink-secondary)' }}
                      >
                        <FolderOpen size={12} />
                        打开目录
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        openTaskDialog({
                          defaultProjectId: inspectedProject.id,
                          defaultMilestoneId: inspectedMilestone.id,
                        })
                      }
                      className="flex h-7 items-center gap-1 rounded-[var(--radius-sm)] px-2.5 text-xs font-medium hover:bg-[var(--bg-hover)]"
                      style={{ background: 'var(--badge-bg)', color: 'var(--ink-primary)' }}
                    >
                      <Plus size={12} />
                      阶段小任务
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleCopyStageReport()}
                      className="sg-link flex h-7 items-center gap-1 px-1.5"
                    >
                      <Copy size={11} />
                      复制汇报
                    </button>
                    <button
                      type="button"
                      onClick={() => openProject(inspectedProject.id, inspectedMilestone.id)}
                      className="flex h-7 items-center gap-1 rounded-[var(--radius-sm)] px-2.5 text-xs font-medium hover:bg-[var(--bg-hover)]"
                      style={{ color: 'var(--ink-secondary)' }}
                    >
                      进入工作台
                      <ArrowUpRight size={12} />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
                  {/* Stage Tasks */}
                  <div>
                    <div className="sg-label mb-2">
                      本阶段任务
                    </div>
                    <div className="flex flex-col gap-1">
                      {tasks
                        .filter((t) => t.milestoneId === inspectedMilestone.id)
                        .map((t) => (
                          <div key={t.id} className="flex items-center gap-2 rounded-[var(--radius-sm)] px-2 py-1 hover:bg-[var(--bg-hover)]">
                            <button
                              type="button"
                              onClick={() => void toggleTaskDone(t.id)}
                              className="flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-[var(--radius-sm)] border"
                              style={{
                                borderColor: t.done ? 'var(--accent)' : 'var(--hairline-strong)',
                                background: t.done ? 'var(--accent)' : 'transparent',
                                color: 'var(--on-accent)',
                              }}
                            >
                              {t.done && <Check size={9} strokeWidth={3} />}
                            </button>
                            <button
                              type="button"
                              onClick={() => openTaskDialog({ taskId: t.id })}
                              className={`flex-1 truncate text-left text-xs ${t.done ? 'line-through opacity-60' : 'font-medium'}`}
                            >
                              {t.title}
                            </button>
                          </div>
                        ))}
                    </div>
                  </div>

                  {/* Stage Deliverables */}
                  <div>
                    <div className="sg-label mb-2 flex items-center gap-1">
                      <PackageCheck size={12} />
                      关联交付物
                    </div>
                    <div className="flex flex-col gap-1.5">
                      {inspectedProject.deliverables
                        .filter((d) => d.milestoneId === inspectedMilestone.id)
                        .map((d) => (
                          <div key={d.id} className="sg-row flex items-center justify-between gap-2 py-1.5 text-xs">
                            <span className="truncate">{d.title}</span>
                            <select
                              value={d.status}
                              onChange={(e) =>
                                void updateDeliverable(inspectedProject.id, d.id, {
                                  status: e.target.value as DeliverableStatus,
                                })
                              }
                              aria-label={`验收状态：${d.title}`}
                              className="shrink-0 cursor-pointer appearance-none rounded-[var(--radius-sm)] px-1.5 py-0.5 text-center text-[11px] font-semibold outline-none"
                              style={{ background: 'var(--accent-soft)', color: 'var(--accent-ink)' }}
                            >
                              {(Object.keys(DELIVERABLE_STATUS_LABEL) as DeliverableStatus[]).map((st) => (
                                <option key={st} value={st}>
                                  {DELIVERABLE_STATUS_LABEL[st]}
                                </option>
                              ))}
                            </select>
                          </div>
                        ))}
                    </div>
                  </div>

                  {/* Stage Summary */}
                  <div>
                    <div className="sg-label mb-2">
                      阶段结论
                    </div>
                    <textarea
                      value={inspectedMilestone.summary}
                      onChange={(e) =>
                        void updateMilestone(inspectedProject.id, inspectedMilestone.id, {
                          summary: e.target.value,
                        })
                      }
                      rows={3}
                      placeholder="写下本阶段验收情况、实验结论或卡点…"
                      className="w-full rounded-[var(--radius-md)] p-2.5 text-xs leading-relaxed outline-none"
                      style={{ background: 'var(--bg-surface)', border: '1px solid var(--hairline)', color: 'var(--ink-primary)' }}
                    />
                  </div>
                </div>
              </motion.section>
            )}
          </AnimatePresence>
        </>
      ) : (
        /* ==================== VIEW 2: LIGHTWEIGHT 7-DAY SCHEDULE ==================== */
        <div
          className="grid grid-cols-1 gap-3 rounded-[var(--radius-lg)] p-4 md:grid-cols-7"
          style={{
            background: 'var(--bg-surface)',
            border: '1px solid var(--hairline-strong)',
            boxShadow: 'var(--shadow-card)',
          }}
        >
          {weekDates.map((date) => {
            const isToday = date === today;
            const dayTasks = tasks
              .filter((t) => (t.scheduledDate ?? t.dueDate) === date)
              .sort((a, b) => (a.scheduledStart ?? '99:99').localeCompare(b.scheduledStart ?? '99:99'));
            return (
              <div
                key={date}
                className="flex min-h-[360px] flex-col gap-2 rounded-[var(--radius-md)] p-2"
                style={{
                  background: isToday ? 'var(--accent-soft)' : 'transparent',
                  borderLeft: isToday ? undefined : '1px solid var(--hairline)',
                }}
              >
                <div
                  className="flex items-center justify-between text-xs font-semibold"
                  style={{ color: isToday ? 'var(--accent-ink)' : 'var(--ink-secondary)' }}
                >
                  <span>{weekdayShort(date)}</span>
                  <span className="font-mono-num">{date.slice(5)}</span>
                </div>
                <div className="flex flex-1 flex-col gap-1.5">
                  {dayTasks.map((t) => {
                    const p = projects.find((x) => x.id === t.projectId);
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => openTaskDialog({ taskId: t.id })}
                        className="rounded-[var(--radius-sm)] p-2 text-left text-xs hover:border-[var(--hairline-strong)]"
                        style={{ background: 'var(--bg-surface)', border: '1px solid var(--hairline)' }}
                      >
                        <div className="mb-0.5 flex items-center gap-1.5 text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                          <span
                            className="h-1.5 w-1.5 rounded-[var(--radius-dot)]"
                            style={{ background: p?.color ?? 'var(--accent)' }}
                          />
                          <span className="font-mono-num">{t.scheduledStart ?? '全天'}</span>
                        </div>
                        <div className={`line-clamp-2 font-medium ${t.done ? 'line-through opacity-60' : ''}`}>
                          {t.title}
                        </div>
                      </button>
                    );
                  })}
                </div>
                <button
                  type="button"
                  onClick={() => openTaskDialog({ defaultScheduledDate: date })}
                  className="rounded-[var(--radius-sm)] py-1 text-center text-[11px] font-medium hover:bg-[var(--bg-surface)]"
                  style={{ color: 'var(--ink-muted)' }}
                >
                  + 排期
                </button>
              </div>
            );
          })}
        </div>
      )}
    </motion.div>
  );
}
