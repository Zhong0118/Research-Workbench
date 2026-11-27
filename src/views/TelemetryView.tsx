import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Download, Copy, Flame, AlertTriangle, CheckCircle2, Clock } from 'lucide-react';
import { MOTIFS } from '../domain/motifs';
import {
  computeDailyTrend,
  computeDeepFlowDistribution,
  computeHeatmap90,
  computePolarClock,
  computeProcrastinationTraps,
  computeProjectHealth,
  computeTodayStats,
  computeWeeklyTelemetry,
} from '../domain/telemetry';
import { desktopBridge } from '../platform/desktop';
import { useSandglassStore } from '../store/useSandglassStore';
import { buildMarkdownDailyReport, buildProjectPhaseReportMarkdown, renderDailyArtifactPng } from '../utils/artifactExport';
import { formatHoursShort, formatTimeHHMM, isoDateOfTs, todayIso } from '../utils/date';
import { PixelMeter } from '../components/PixelMeter';
import { ChartTooltip, TipRow } from '../components/ChartTooltip';
import { useChartTip } from '../hooks/useChartTip';
import { phaseCode, phaseName } from '../domain/phase';
import { DELIVERABLE_STATUS_LABEL } from '../domain/types';

const ARCHIVE_PAGE_SIZE = 4;
const WEEKDAY = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
const dayTitle = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  return `${m}月${d}日 ${WEEKDAY[new Date(y, m - 1, d).getDay()]}`;
};
type HeatCell = { date: string; focusMinutes: number; completedTasks: number; level: number };

export function TelemetryView() {
  const {
    projects,
    tasks,
    focusSessions,
    dailyReviews,
    settings,
    upsertDailyReview,
    breakdownTaskQuick,
    showToast,
  } = useSandglassStore();

  const today = todayIso();
  const motif = MOTIFS[settings.motif];
  const review = dailyReviews.find((r) => r.date === today);

  const heatTip = useChartTip<HeatCell>();
  const trendTip = useChartTip<{ idx: number }>();
  // 档案按项目筛选（项目是第一身份），并分页
  const [archiveProject, setArchiveProject] = useState<string>('all');
  const [archivePage, setArchivePage] = useState(0);

  /** 每天各项目的专注分钟（悬停热力图时显示当天投到了哪些项目） */
  const dayProjectMinutes = useMemo(() => {
    const map = new Map<string, Map<string | null, number>>();
    for (const s of focusSessions) {
      const d = isoDateOfTs(s.endedAt);
      const m = map.get(d) ?? new Map<string | null, number>();
      m.set(s.projectId, (m.get(s.projectId) ?? 0) + s.durationMinutes);
      map.set(d, m);
    }
    return map;
  }, [focusSessions]);
  const projectById = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects]);

  const phaseArchive = useMemo(() => {
    const list: Array<{
      project: (typeof projects)[number];
      milestone: (typeof projects)[number]['milestones'][number];
      deliverablesCount: number;
      deliveredCount: number;
    }> = [];
    for (const p of projects) {
      if (archiveProject !== 'all' && p.id !== archiveProject) continue;
      for (const ms of p.milestones) {
        if (!ms.done && !ms.summary.trim()) continue;
        const relDel = p.deliverables.filter((d) => d.milestoneId === ms.id);
        list.push({
          project: p,
          milestone: ms,
          deliverablesCount: relDel.length,
          deliveredCount: relDel.filter((d) => d.status === 'delivered').length,
        });
      }
    }
    return list.sort((a, b) => b.milestone.date.localeCompare(a.milestone.date));
  }, [projects, archiveProject]);
  const archivePages = Math.max(1, Math.ceil(phaseArchive.length / ARCHIVE_PAGE_SIZE));
  const safeArchivePage = Math.min(archivePage, archivePages - 1);
  const archiveSlice = phaseArchive.slice(safeArchivePage * ARCHIVE_PAGE_SIZE, (safeArchivePage + 1) * ARCHIVE_PAGE_SIZE);

  const todayStats = useMemo(
    () => computeTodayStats(tasks, projects, focusSessions, settings.dailyGoalHours),
    [focusSessions, projects, settings.dailyGoalHours, tasks],
  );
  const weekly = useMemo(() => computeWeeklyTelemetry(tasks, focusSessions), [focusSessions, tasks]);
  const polar = useMemo(() => computePolarClock(focusSessions), [focusSessions]);
  const trend14 = useMemo(() => computeDailyTrend(tasks, focusSessions, 14), [focusSessions, tasks]);
  const deepFlow = useMemo(() => computeDeepFlowDistribution(focusSessions), [focusSessions]);
  const heatmap91 = useMemo(() => computeHeatmap90(tasks, focusSessions, 91), [focusSessions, tasks]);
  const projectHealth = useMemo(
    () => computeProjectHealth(projects, tasks, focusSessions),
    [focusSessions, projects, tasks],
  );
  const traps = useMemo(() => computeProcrastinationTraps(tasks), [tasks]);

  const maxTrendMins = Math.max(60, ...trend14.map((d) => d.focusMinutes));
  const maxTrendTasks = Math.max(3, ...trend14.map((d) => d.completedTasks));

  const handleExportPng = async () => {
    const dataUrl = renderDailyArtifactPng(todayStats, review, settings.motif);
    if (!dataUrl) return;
    const saved = await desktopBridge.savePngDataUrl(`sandglass-${today}.png`, dataUrl);
    if (saved) showToast(`已导出高清沉淀卡：${saved}`);
  };

  const handleCopyMarkdown = async () => {
    const md = buildMarkdownDailyReport(todayStats, projects, review, settings.motif);
    try {
      await navigator.clipboard.writeText(md);
      showToast('已复制今日 Markdown 日报到剪贴板');
    } catch {
      const saved = await desktopBridge.saveTextFile(`sandglass-report-${today}.md`, md);
      if (saved) showToast(`已保存 Markdown 日报：${saved}`);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
      className="flex flex-col gap-5"
    >
      {/* ==================== 4 KPI TELEMETRY CARDS ==================== */}
      <div
        className="grid grid-cols-2 gap-y-4 py-1 xl:grid-cols-4"
        style={{ borderBottom: '1px solid var(--hairline)' }}
      >
        {[
          {
            label: '本周累计专注时长',
            val: formatHoursShort(weekly.thisWeekMinutes),
            sub: `${weekly.weekDeltaMinutes >= 0 ? '↑ 较上周 +' : '↓ 较上周 -'}${formatHoursShort(Math.abs(weekly.weekDeltaMinutes))}`,
            tone: 'var(--accent-ink)',
          },
          {
            label: '任务按时完成率',
            val: `${weekly.onTimeRate}%`,
            sub:
              weekly.currentOverdueCount > 0
                ? `本周完成 ${weekly.completedThisWeek} 项 · 当前逾期 ${weekly.currentOverdueCount} 项`
                : `本周完成 ${weekly.completedThisWeek} 项 · 连续 ${weekly.streakDays} 天`,
            tone: weekly.currentOverdueCount > 0 ? 'var(--danger)' : 'var(--accent-ink)',
          },
          {
            label: '高效专注时段',
            val: polar.peakWindowLabel,
            sub: `深度专注占比 ${deepFlow.deepPercent}% · 最长 ${deepFlow.longestSessionMinutes}m`,
            tone: 'var(--accent-ink)',
          },
          {
            label: '本周分心记录',
            val: `${weekly.distractionsThisWeek} 次`,
            sub: `主要原因：${weekly.topDistractionReason}`,
            tone: 'var(--warning)',
          },
        ].map((kpi, idx) => (
          <motion.div
            key={kpi.label}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: idx * 0.03, duration: 0.16 }}
            className="px-5 pb-4 first:pl-0"
            style={{ borderLeft: idx % 4 === 0 ? undefined : '1px solid var(--hairline)' }}
          >
            <div className="sg-label">{kpi.label}</div>
            <div className="font-mono-num mt-1 text-[26px] tracking-tight" style={{ color: 'var(--ink-primary)' }}>
              {kpi.val}
            </div>
            <div className="font-mono-num mt-0.5 text-[11.5px]" style={{ color: kpi.tone }}>
              {kpi.sub}
            </div>
          </motion.div>
        ))}
      </div>

      {/* ==================== MAIN TELEMETRY + DAILY ARTIFACT RECEIPT ==================== */}
      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1.38fr)_minmax(340px,0.9fr)]">
        {/* Left Analytics Suite */}
        <div className="flex flex-col gap-4">
          {/* Row 1: 24H Polar Clock + 14-Day Dual Trend Wave */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-[236px_minmax(0,1fr)]">
            {/* 24h Polar Flow Clock */}
            <div
              className="flex flex-col items-center pt-4"              style={{ borderTop: '1px solid var(--hairline)' }}
            >
              <div className="mb-1 flex w-full items-center justify-between">
                <h2 className="sg-section-title">24 小时专注分布</h2>
                <span className="num text-xs" style={{ color: 'var(--accent-ink)' }}>
                  峰值 {String(polar.peakHour).padStart(2, '0')}:00
                </span>
              </div>
              <svg width="186" height="186" viewBox="0 0 186 186" className="my-1">
                <circle cx="93" cy="93" r="70" fill="none" stroke="var(--hairline)" strokeWidth="1" />
                <circle cx="93" cy="93" r="46" fill="none" stroke="var(--hairline)" strokeWidth="1" strokeDasharray="3 3" />
                {polar.buckets.map((b) => {
                  if (b.ratio <= 0.02) return null;
                  const a0 = ((b.hour / 24) * 360 - 90) * (Math.PI / 180);
                  const a1 = (((b.hour + 1) / 24) * 360 - 90) * (Math.PI / 180);
                  const r = 26 + b.ratio * 44;
                  const x1 = 93 + Math.cos(a0) * r;
                  const y1 = 93 + Math.sin(a0) * r;
                  const x2 = 93 + Math.cos(a1) * r;
                  const y2 = 93 + Math.sin(a1) * r;
                  return (
                    <path
                      key={b.hour}
                      d={`M93 93 L${x1.toFixed(1)} ${y1.toFixed(1)} A${r.toFixed(1)} ${r.toFixed(1)} 0 0 1 ${x2.toFixed(1)} ${y2.toFixed(1)} Z`}
                      fill="var(--accent)"
                      fillOpacity={0.22 + b.ratio * 0.68}
                    />
                  );
                })}
                <circle cx="93" cy="93" r="24" fill="var(--bg-surface)" />
                <text x="93" y="90" textAnchor="middle" fontSize="12" fontWeight="700" fill="var(--ink-primary)">
                  黄金窗
                </text>
                <text x="93" y="105" textAnchor="middle" fontSize="11" fontWeight="600" fill="var(--accent-ink)">
                  {String(polar.peakHour).padStart(2, '0')}h
                </text>
                <text x="93" y="14" textAnchor="middle" fontSize="11" fill="var(--ink-muted)">00</text>
                <text x="174" y="97" textAnchor="middle" fontSize="11" fill="var(--ink-muted)">06</text>
                <text x="93" y="180" textAnchor="middle" fontSize="11" fill="var(--ink-muted)">12</text>
                <text x="12" y="97" textAnchor="middle" fontSize="11" fill="var(--ink-muted)">18</text>
              </svg>
            </div>

            {/* 14-Day Focus Minutes vs Completed Tasks Trend (with Y-axis + task line/dots!) */}
            <div
              className="pt-4"              style={{ borderTop: '1px solid var(--hairline)' }}
            >
              <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-3">
                <h2 className="sg-section-title">近 14 天投入与产出</h2>
                <span className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                  柱 = 专注分钟 · 点 = 完成任务
                </span>
              </div>
              <div className="grid grid-cols-[34px_minmax(0,1fr)] items-end gap-2">
                <div className="num flex h-[134px] flex-col justify-between pb-5 text-right text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                  <span>{maxTrendMins}m</span>
                  <span>{Math.round(maxTrendMins / 2)}m</span>
                  <span>0m</span>
                </div>
                <div ref={trendTip.ref} className="relative h-[134px]" onMouseLeave={trendTip.hide}>
                  <svg viewBox="0 0 420 112" preserveAspectRatio="none" className="h-[112px] w-full overflow-visible">
                    {trendTip.tip && (
                      <rect
                        x={trendTip.tip.data.idx * 30}
                        y="0"
                        width="30"
                        height="112"
                        fill="var(--badge-bg)"
                      />
                    )}
                    <line x1="0" y1="0" x2="420" y2="0" stroke="var(--hairline)" strokeDasharray="3 3" />
                    <line x1="0" y1="56" x2="420" y2="56" stroke="var(--hairline)" strokeDasharray="3 3" />
                    <line x1="0" y1="112" x2="420" y2="112" stroke="var(--hairline)" />
                    {trend14.map((pt, idx) => {
                      const x = idx * 30 + 7;
                      const h = Math.max(4, (pt.focusMinutes / maxTrendMins) * 102);
                      const isToday = idx === trend14.length - 1;
                      return (
                        <rect
                          key={pt.date}
                          x={x}
                          y={112 - h}
                          width="16"
                          height={h}
                          rx="4"
                          fill={isToday || trendTip.tip?.data.idx === idx ? 'var(--accent)' : 'var(--heat-2)'}
                        />
                      );
                    })}
                    {/* Completed task polyline + dots */}
                    <polyline
                      fill="none"
                      stroke="var(--ink-primary)"
                      strokeWidth="1.8"
                      strokeOpacity="0.65"
                      points={trend14
                        .map((pt, idx) => {
                          const cx = idx * 30 + 15;
                          const cy = 104 - (pt.completedTasks / maxTrendTasks) * 90;
                          return `${cx},${cy.toFixed(1)}`;
                        })
                        .join(' ')}
                    />
                    {trend14.map((pt, idx) => {
                      const cx = idx * 30 + 15;
                      const cy = 104 - (pt.completedTasks / maxTrendTasks) * 90;
                      return (
                        <circle
                          key={`dot-${pt.date}`}
                          cx={cx}
                          cy={cy}
                          r={pt.completedTasks > 0 ? 3.5 : 2}
                          fill={pt.completedTasks > 0 ? 'var(--ink-primary)' : 'var(--bg-surface)'}
                          stroke="var(--ink-primary)"
                          strokeWidth="1.5"
                        />
                      );
                    })}
                    {/* 悬停热区：整列都能触发，不必精确指到柱子或圆点 */}
                    {trend14.map((pt, idx) => (
                      <rect
                        key={`hit-${pt.date}`}
                        x={idx * 30}
                        y="0"
                        width="30"
                        height="112"
                        fill="transparent"
                        onMouseMove={(e) => trendTip.show(e, { idx })}
                      />
                    ))}
                  </svg>
                  {trendTip.tip && trend14[trendTip.tip.data.idx] && (
                    <ChartTooltip
                      x={trendTip.tip.x}
                      y={trendTip.tip.y}
                      containerWidth={trendTip.tip.w}
                      title={dayTitle(trend14[trendTip.tip.data.idx].date)}
                    >
                      <TipRow label="专注" value={formatHoursShort(trend14[trendTip.tip.data.idx].focusMinutes)} color="var(--heat-2)" />
                      <TipRow label="完成任务" value={`${trend14[trendTip.tip.data.idx].completedTasks} 项`} color="var(--ink-primary)" />
                    </ChartTooltip>
                  )}
                  <div className="num mt-1.5 flex justify-between text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                    <span>{trend14[0]?.label}</span>
                    <span>{trend14[4]?.label}</span>
                    <span>{trend14[9]?.label}</span>
                    <span>{trend14[13]?.label}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Row 2: 90-Day Sand Heatmap + Deep Flow Ratio */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-[minmax(0,1.35fr)_minmax(210px,0.75fr)]">
            <div
              className="pt-4"              style={{ borderTop: '1px solid var(--hairline)' }}
            >
              <div className="mb-2 flex items-center justify-between">
                <h2 className="sg-section-title">近 13 周专注热力图</h2>
                <span className="num text-xs" style={{ color: 'var(--ink-muted)' }}>
                  91 天 · 连续记录 {weekly.streakDays} 天
                </span>
              </div>
              <div ref={heatTip.ref} className="relative grid grid-cols-[18px_minmax(0,1fr)] gap-1.5" onMouseLeave={heatTip.hide}>
                <div className="flex flex-col justify-between py-0.5 text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                  <span>一</span>
                  <span>四</span>
                  <span>日</span>
                </div>
                <div className="grid grid-flow-col grid-rows-7 gap-1">
                  {heatmap91.map((cell) => (
                    <button
                      key={cell.date}
                      type="button"
                      onMouseMove={(e) => heatTip.show(e, cell)}
                      onFocus={(e) => {
                        const r = e.currentTarget.getBoundingClientRect();
                        heatTip.show({ clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 } as React.MouseEvent, cell);
                      }}
                      onBlur={heatTip.hide}
                      className="aspect-square rounded-[var(--radius-sm)] transition-transform hover:scale-125"
                      style={{
                        background: `var(--heat-${cell.level})`,
                        outline: heatTip.tip?.data.date === cell.date ? '1.5px solid var(--ink-primary)' : undefined,
                        outlineOffset: 1,
                      }}
                      aria-label={`${cell.date} 专注 ${cell.focusMinutes} 分钟`}
                    />
                  ))}
                </div>
                {heatTip.tip && (
                  <ChartTooltip
                    x={heatTip.tip.x}
                    y={heatTip.tip.y}
                    containerWidth={heatTip.tip.w}
                    title={dayTitle(heatTip.tip.data.date)}
                  >
                    {heatTip.tip.data.focusMinutes === 0 && heatTip.tip.data.completedTasks === 0 ? (
                      <span style={{ color: 'var(--ink-muted)' }}>这天没有记录</span>
                    ) : (
                      <>
                        <TipRow label="专注" value={formatHoursShort(heatTip.tip.data.focusMinutes)} />
                        <TipRow label="完成任务" value={`${heatTip.tip.data.completedTasks} 项`} />
                        {[...(dayProjectMinutes.get(heatTip.tip.data.date)?.entries() ?? [])]
                          .sort((a, b) => b[1] - a[1])
                          .slice(0, 4)
                          .map(([pid, mins]) => {
                            const proj = pid ? projectById.get(pid) : undefined;
                            return (
                              <TipRow
                                key={pid ?? 'free'}
                                label={proj?.title ?? '自由专注'}
                                value={formatHoursShort(mins)}
                                color={proj?.color ?? 'var(--hairline-strong)'}
                              />
                            );
                          })}
                      </>
                    )}
                  </ChartTooltip>
                )}
              </div>
              <div className="mt-2.5 flex items-center justify-end gap-1.5 text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                <span>少</span>
                {[0, 1, 2, 3, 4].map((lvl) => (
                  <span
                    key={lvl}
                    className="h-2.5 w-2.5 rounded-[var(--radius-dot)]"
                    style={{ background: `var(--heat-${lvl})` }}
                  />
                ))}
                <span>多</span>
              </div>
            </div>

            {/* Deep Flow Distribution */}
            <div
              className="flex flex-col pt-4" style={{ borderTop: '1px solid var(--hairline)' }}
            >
              <div>
                <h2 className="sg-section-title">专注深度分布</h2>
                <p className="font-mono-num mt-0.5 text-xs" style={{ color: 'var(--ink-muted)' }}>
                  均值 {deepFlow.averageSessionMinutes}m · 最长 {deepFlow.longestSessionMinutes}m
                </p>
              </div>
              <div className="mt-4 flex flex-col gap-3 text-xs">
                {[
                  { label: '深度专注 (≥30m)', count: deepFlow.deepCount, color: 'var(--accent)' },
                  { label: '标准番茄 (15-29m)', count: deepFlow.standardCount, color: 'var(--heat-2)' },
                  { label: '短时段 (<15m)', count: deepFlow.fragmentCount, color: 'var(--heat-1)' },
                ].map((row) => {
                  const total = Math.max(1, focusSessions.length);
                  const pct = Math.round((row.count / total) * 100);
                  return (
                    <div key={row.label}>
                      <div className="mb-1.5 flex justify-between font-medium">
                        <span>{row.label}</span>
                        <span className="font-mono-num" style={{ color: 'var(--ink-muted)' }}>
                          {row.count} ({pct}%)
                        </span>
                      </div>
                      <PixelMeter blocks={16} height={7} value={pct} color={row.color} />
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Row 3: Project Health & Procrastination Radar */}
          <div
            className="pt-4"            style={{ borderTop: '1px solid var(--hairline)' }}
          >
            <div className="mb-3.5 flex items-center justify-between">
              <h2 className="sg-section-title">项目进度与顺延提醒</h2>
              <span className="font-mono-num text-xs" style={{ color: 'var(--ink-muted)' }}>
                {traps.length} 项顺延 ≥3 次
              </span>
            </div>
            <div className="flex flex-col gap-3">
              {projectHealth
                .filter((h) => h.project.status !== 'done')
                .map((h) => (
                  <div key={h.project.id}>
                    <div className="mb-1.5 flex items-center justify-between text-xs font-semibold">
                      <span className="flex items-center gap-2">
                        <span className="h-2 w-2 rounded-[var(--radius-dot)]" style={{ background: h.project.color }} />
                        {h.project.title}
                        {h.stagnant && (
                          <span
                            className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] px-1.5 py-0.5 text-[11px]"
                            style={{ background: 'var(--warning-soft)', color: 'var(--warning)' }}
                          >
                            <AlertTriangle size={11} />
                            已停滞 {h.daysSinceActivity} 天
                          </span>
                        )}
                        {h.atRisk && (
                          <span
                            className="rounded-[var(--radius-sm)] px-1.5 py-0.5 text-[11px]"
                            style={{ background: 'var(--danger-soft)', color: 'var(--danger)' }}
                          >
                            DDL 紧张
                          </span>
                        )}
                      </span>
                      <span className="font-mono-num" style={{ color: 'var(--ink-muted)' }}>
                        {formatHoursShort(h.totalFocusMinutes)} · {h.progressPercent}%
                      </span>
                    </div>
                    <PixelMeter
                      blocks={28}
                      height={7}
                      value={h.progressPercent}
                      color={h.stagnant ? 'var(--warning)' : h.project.color}
                    />
                  </div>
                ))}
            </div>

            {traps.length > 0 && (
              <div className="mt-4 pt-3.5" style={{ borderTop: '1px solid var(--hairline)' }}>
                <div className="mb-2 flex items-center gap-1.5 text-xs font-bold" style={{ color: 'var(--warning)' }}>
                  <Flame size={13} />
                  高频顺延任务（建议拆分为 10 分钟子步骤）
                </div>
                <div className="flex flex-col gap-1.5">
                  {traps.map((t) => (
                    <div
                      key={t.id}
                      className="sg-row flex items-center justify-between gap-2 py-2 text-xs"
                    >
                      <span className="truncate font-medium">{t.title}</span>
                      <div className="flex shrink-0 items-center gap-2">
                        <span className="num font-semibold" style={{ color: 'var(--warning)' }}>
                          顺延 {t.deferCount} 次
                        </span>
                        <button onClick={() => void breakdownTaskQuick(t.id)} className="sg-link font-medium">
                          拆分子步骤
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
          {/* Row 4: Phase Summaries & Deliverables Archive (filterable by Stakeholder) */}
          <div
            className="pt-4"            style={{ borderTop: '1px solid var(--hairline)' }}
          >
            <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2">
              <h2 className="sg-section-title">阶段性总结与交付档案</h2>
              <div className="flex flex-wrap gap-1">
                {[{ id: 'all', title: '全部项目', color: '' }, ...projects].map((p) => {
                  const on = archiveProject === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        setArchiveProject(p.id);
                        setArchivePage(0);
                      }}
                      className="flex items-center gap-1.5 rounded-[var(--radius-sm)] px-2 py-0.5 text-[11px] font-medium"
                      style={{
                        background: on ? 'var(--accent-soft)' : 'transparent',
                        color: on ? 'var(--accent-ink)' : 'var(--ink-secondary)',
                      }}
                    >
                      {p.color && <span className="h-1.5 w-1.5 rounded-[var(--radius-dot)]" style={{ background: p.color }} />}
                      <span className="max-w-[140px] truncate">{p.title}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-col gap-3">
              {phaseArchive.length === 0 ? (
                <div className="py-4 text-xs" style={{ color: 'var(--ink-muted)' }}>
                  在项目工作台或时间轴填写阶段总结后，将自动汇总归档在此
                </div>
              ) : (
                archiveSlice.map(({ project, milestone, deliverablesCount, deliveredCount }) => {
                  const relDeliverables = project.deliverables.filter(
                    (d) => d.milestoneId === milestone.id,
                  );
                  return (
                    <div key={milestone.id} className="sg-row pb-3">
                      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span
                            className="h-2 w-2 rounded-[var(--radius-dot)]"
                            style={{ background: project.color }}
                          />
                          <strong className="font-bold">{project.title}</strong>
                          <span style={{ color: 'var(--ink-muted)' }}>›</span>
                          <span style={{ color: 'var(--ink-secondary)' }}>
                            {phaseCode(project.milestones.indexOf(milestone))} · {phaseName(milestone.title)}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 text-[11px]">
                          <span className="font-mono-num" style={{ color: 'var(--ink-muted)' }}>
                            {milestone.startDate} ~ {milestone.date} · 交付 {deliveredCount}/{deliverablesCount}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              const md = buildProjectPhaseReportMarkdown(
                                project,
                                tasks,
                                focusSessions,
                                milestone.id,
                              );
                              void navigator.clipboard
                                .writeText(md)
                                .then(() => showToast('已复制阶段总结汇报 Markdown'));
                            }}
                            className="sg-link flex items-center gap-1 text-[11px]"
                          >
                            <Copy size={10} />
                            复制汇报
                          </button>
                        </div>
                      </div>
                      {milestone.summary && (
                        <p className="text-xs leading-relaxed" style={{ color: 'var(--ink-primary)' }}>
                          {milestone.summary}
                        </p>
                      )}
                      {relDeliverables.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {relDeliverables.map((d) => (
                            <span
                              key={d.id}
                              className="sg-chip"
                              style={{ background: 'var(--badge-bg)', color: 'var(--ink-secondary)' }}
                            >
                              {d.title} · {DELIVERABLE_STATUS_LABEL[d.status]}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
            {archivePages > 1 && (
              <div className="mt-3 flex items-center justify-between text-[11.5px]" style={{ color: 'var(--ink-muted)' }}>
                <span className="num">
                  共 {phaseArchive.length} 个阶段 · 第 {safeArchivePage + 1} / {archivePages} 页
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={safeArchivePage === 0}
                    onClick={() => setArchivePage(safeArchivePage - 1)}
                    className="rounded-[var(--radius-sm)] px-2 py-1 font-medium enabled:hover:bg-[var(--bg-hover)] disabled:opacity-40"
                    style={{ color: 'var(--ink-secondary)' }}
                  >
                    ← 上一页
                  </button>
                  {Array.from({ length: archivePages }, (_, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => setArchivePage(i)}
                      aria-current={i === safeArchivePage ? 'page' : undefined}
                      className="num h-6 min-w-6 rounded-[var(--radius-sm)] px-1.5 font-semibold"
                      style={{
                        background: i === safeArchivePage ? 'var(--accent-soft)' : 'transparent',
                        color: i === safeArchivePage ? 'var(--accent-ink)' : 'var(--ink-secondary)',
                      }}
                    >
                      {i + 1}
                    </button>
                  ))}
                  <button
                    type="button"
                    disabled={safeArchivePage >= archivePages - 1}
                    onClick={() => setArchivePage(safeArchivePage + 1)}
                    className="rounded-[var(--radius-sm)] px-2 py-1 font-medium enabled:hover:bg-[var(--bg-hover)] disabled:opacity-40"
                    style={{ color: 'var(--ink-secondary)' }}
                  >
                    下一页 →
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* ==================== RIGHT: DAILY ARTIFACT RECEIPT & 1-MIN REFLECTION ==================== */}
        <div className="flex flex-col gap-4">
          <aside
            className="relative overflow-hidden rounded-[var(--radius-xl)] p-5"
            style={{
              background: 'var(--bg-chamber)',
              color: 'var(--ink-on-dark)',
              border: '1px solid var(--hairline-strong)',
              boxShadow: 'var(--shadow-chamber)',
            }}
          >
            <div
              className="mb-4 flex items-center justify-between pb-3.5"
              style={{ borderBottom: '1px dashed color-mix(in srgb, var(--ink-on-dark) 22%, transparent)' }}
            >
              <div>
                <div className="sg-display text-base" style={{ color: 'var(--ink-on-dark)' }}>{motif.artifactTitle}</div>
                <div className="font-mono-num text-[11.5px]" style={{ color: 'var(--ink-on-dark-accent)' }}>
                  {motif.english.toUpperCase()} LOG #{today}
                </div>
              </div>
              <span className="rounded-[var(--radius-btn)] px-3 py-1 text-xs font-bold" style={{ background: 'color-mix(in srgb, var(--ink-on-dark-accent) 18%, transparent)', color: 'var(--ink-on-dark-accent)' }}>
                推进评级 {todayStats.grade}
              </span>
            </div>

            <div className="mb-3.5 flex items-baseline justify-between">
              <div>
                <div className="text-xs text-[var(--ink-on-dark-muted)]">今日专注</div>
                <div className="num text-4xl font-extrabold tracking-tight text-[var(--ink-on-dark)]">
                  {formatHoursShort(todayStats.focusMinutes)}
                </div>
              </div>
              <div className="text-right">
                <div className="text-xs text-[var(--ink-on-dark-muted)]">{motif.progressVerb}</div>
                <div className="num text-2xl font-bold text-[var(--ink-on-dark)]">
                  {todayStats.doneCount} / {todayStats.totalCount}
                </div>
              </div>
            </div>

            {/* Strata pixel meter + legend */}
            <div className="mb-2.5">
              <PixelMeter
                blocks={22}
                height={8}
                emptyColor="color-mix(in srgb, var(--ink-on-dark) 10%, transparent)"
                segments={todayStats.strata.map((seg) => ({ percent: seg.percent, color: seg.color }))}
              />
            </div>
            <div className="mb-4 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-[var(--ink-on-dark-muted)]">
              {todayStats.strata.slice(0, 3).map((seg) => (
                <span key={seg.label} className="num inline-flex items-center gap-1">
                  <span
                    className="h-2 w-2 rounded-[var(--radius-dot)]"
                    style={{ background: seg.color }}
                  />
                  {seg.label.slice(0, 10)} {seg.percent}%
                </span>
              ))}
            </div>

            {/* Auto-aggregated completed timeline */}
            <div className="mb-4 flex max-h-52 flex-col overflow-y-auto">
              {todayStats.completedToday.length === 0 ? (
                <div className="py-4 text-xs text-[var(--ink-on-dark-muted)]">完成今日第一项任务后，成果流将自动落在此处。</div>
              ) : (
                todayStats.completedToday.map((t) => (
                  <div
                    key={t.id}
                    className="flex items-baseline gap-2.5 py-2 text-xs"
                    style={{ borderBottom: '1px solid color-mix(in srgb, var(--ink-on-dark) 12%, transparent)' }}
                  >
                    <span className="font-mono-num shrink-0" style={{ color: 'var(--ink-on-dark-accent)' }}>
                      {t.completedAt ? formatTimeHHMM(t.completedAt) : '--:--'}
                    </span>
                    <span className="flex-1 text-[var(--ink-on-dark)]">{t.title}</span>
                  </div>
                ))
              )}
            </div>

            <div className="mb-4 rounded-[var(--radius-xl)] bg-[color-mix(in_srgb,var(--ink-on-dark)_7%,transparent)] px-3.5 py-2.5 text-xs leading-relaxed text-[var(--ink-on-dark-muted)]">
              「{review?.winNote?.trim() || '可在下方晚间复盘中记录今天的关键进展。'}」
            </div>

            <div className="flex gap-2">
              <motion.button
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.96 }}
                onClick={() => void handleExportPng()}
                className="flex h-9 flex-1 items-center justify-center gap-1.5 rounded-[var(--radius-btn)] text-xs font-semibold hover:brightness-110"
                style={{ background: 'var(--accent)', color: 'var(--on-accent)' }}
              >
                <Download size={14} />
                导出 PNG 小结卡
              </motion.button>
              <motion.button
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.96 }}
                onClick={() => void handleCopyMarkdown()}
                className="flex h-9 flex-1 items-center justify-center gap-1.5 rounded-[var(--radius-btn)] bg-[color-mix(in_srgb,var(--ink-on-dark)_12%,transparent)] text-xs font-semibold text-[var(--ink-on-dark)] hover:bg-[color-mix(in_srgb,var(--ink-on-dark)_20%,transparent)]"
              >
                <Copy size={14} />
                复制 Markdown 日报
              </motion.button>
            </div>
          </aside>

          {/* 1-Minute Evening Reflection Form */}
          <div
            className="pt-4"            style={{ borderTop: '1px solid var(--hairline)' }}
          >
            <div className="mb-3 flex items-center justify-between">
              <h2 className="sg-section-title flex items-center gap-1.5">
                <CheckCircle2 size={15} style={{ color: 'var(--ink-muted)' }} />
                晚间 1 分钟复盘
              </h2>
              <span className="num flex items-center gap-1 text-xs" style={{ color: 'var(--ink-muted)' }}>
                <Clock size={12} />
                实时自动保存
              </span>
            </div>

            <div className="flex flex-col gap-3">
              <div>
                <label className="sg-label mb-1 block">
                  今天最有实质进展的事
                </label>
                <textarea
                  value={review?.winNote ?? ''}
                  onChange={(e) => void upsertDailyReview(today, { winNote: e.target.value })}
                  rows={2}
                  placeholder="哪怕只有一小步，写下来就会立刻有掌控感…"
                  className="w-full rounded-[var(--radius-md)] px-3 py-2 text-xs leading-relaxed outline-none focus:border-[var(--accent)]"
                  style={{ background: 'var(--bg-surface)', border: '1px solid var(--hairline)', color: 'var(--ink-primary)' }}
                />
              </div>

              <div>
                <label className="sg-label mb-1 block">
                  卡点或分心原因
                </label>
                <textarea
                  value={review?.blockerNote ?? ''}
                  onChange={(e) => void upsertDailyReview(today, { blockerNote: e.target.value })}
                  rows={2}
                  placeholder="是什么打断了节奏？明天怎么绕开？"
                  className="w-full rounded-[var(--radius-md)] px-3 py-2 text-xs leading-relaxed outline-none focus:border-[var(--accent)]"
                  style={{ background: 'var(--bg-surface)', border: '1px solid var(--hairline)', color: 'var(--ink-primary)' }}
                />
              </div>

              <div>
                <label className="sg-label mb-1 block">
                  明天打开电脑第一步做什么
                </label>
                <textarea
                  value={review?.nextStepNote ?? ''}
                  onChange={(e) => void upsertDailyReview(today, { nextStepNote: e.target.value })}
                  rows={2}
                  placeholder="定一个 10 分钟就能启动的具体动作…"
                  className="w-full rounded-[var(--radius-md)] px-3 py-2 text-xs leading-relaxed outline-none focus:border-[var(--accent)]"
                  style={{ background: 'var(--bg-surface)', border: '1px solid var(--hairline)', color: 'var(--ink-primary)' }}
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </motion.div>
  );
}
