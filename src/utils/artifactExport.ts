import { MOTIFS } from '../domain/motifs';
import type { TodayStats } from '../domain/telemetry';
import {
  DELIVERABLE_STATUS_LABEL,
  type DailyReview,
  type FocusSession,
  type MotifKey,
  type Project,
  type Task,
} from '../domain/types';
import { formatHoursShort, formatTimeHHMM, todayIso } from './date';

export function buildProjectPhaseReportMarkdown(
  project: Project,
  tasks: Task[],
  sessions: FocusSession[],
  milestoneId?: string | null,
): string {
  const targetMilestone = milestoneId
    ? project.milestones.find((m) => m.id === milestoneId) ?? null
    : null;

  const projTasks = tasks.filter(
    (t) => t.projectId === project.id && (!targetMilestone || t.milestoneId === targetMilestone.id),
  );
  const doneTasks = projTasks.filter((t) => t.done);
  const openTasks = projTasks.filter((t) => !t.done);
  // 单阶段报告只统计归属该阶段任务的专注；整项目报告统计全部专注
  const scopedTaskIds = new Set(projTasks.map((t) => t.id));
  const projMinutes = sessions
    .filter(
      (s) =>
        s.projectId === project.id &&
        (!targetMilestone || (s.taskId !== null && scopedTaskIds.has(s.taskId))),
    )
    .reduce((acc, s) => acc + s.durationMinutes, 0);

  const deliverables = project.deliverables.filter(
    (d) => !targetMilestone || d.milestoneId === targetMilestone.id,
  );

  const lines: string[] = [
    `# ${project.title}${targetMilestone ? ` · ${targetMilestone.title}` : ''}`,
    '',
    `- **报告日期**：${todayIso()}`,
    ...(project.stakeholder ? [`- **作用对象 / 归属方**：${project.stakeholder}`] : []),
    ...(targetMilestone
      ? [`- **阶段周期**：${targetMilestone.startDate} ~ ${targetMilestone.date}（${targetMilestone.done ? '已完成' : '推进中'}）`]
      : [`- **项目周期**：${project.startDate} ~ ${project.deadline ?? '持续推进'}`]),
    `- **任务闭环**：${doneTasks.length} / ${projTasks.length} 项 · 累计投入 ${formatHoursShort(projMinutes)}`,
  ];

  if (targetMilestone?.summary) {
    lines.push('', '## 阶段性总结', targetMilestone.summary);
  } else if (!targetMilestone && project.milestones.some((m) => m.summary)) {
    lines.push('', '## 各阶段总结');
    for (const ms of project.milestones) {
      if (ms.summary) {
        lines.push(`- **${ms.title}**（${ms.startDate} ~ ${ms.date}）：${ms.summary}`);
      }
    }
  }

  if (deliverables.length > 0) {
    lines.push('', '## 交付物与验收情况');
    for (const d of deliverables) {
      lines.push(
        `- [${DELIVERABLE_STATUS_LABEL[d.status]}] **${d.title}**${d.outcomeNote ? `：${d.outcomeNote}` : ''}`,
      );
    }
  }

  if (doneTasks.length > 0) {
    lines.push('', '## 已完成任务');
    for (const t of doneTasks) {
      lines.push(`- [x] ${t.title}${t.actualMinutes ? ` (${t.actualMinutes}m)` : ''}`);
    }
  }

  if (openTasks.length > 0) {
    lines.push('', '## 进行中 / 下一步');
    for (const t of openTasks) {
      lines.push(`- [ ] ${t.title}`);
    }
  }

  if (project.links.length > 0 || project.localPaths.length > 0) {
    lines.push('', '## 关联链接与本地目录');
    for (const l of project.links) {
      lines.push(`- [${l.label}](${l.url})`);
    }
    for (const lp of project.localPaths) {
      lines.push(`- 本地路径（${lp.label}）：\`${lp.path}\``);
    }
  }

  return lines.join('\n');
}

export function buildMarkdownDailyReport(
  todayStats: TodayStats,
  projects: Project[],
  review: DailyReview | undefined,
  motif: MotifKey,
): string {
  const m = MOTIFS[motif];
  const projMap = new Map(projects.map((p) => [p.id, p.title]));
  const lines: string[] = [
    `# ${m.name} · 每日沉淀报告 (${todayStats.todayDate})`,
    '',
    `- **推进评级**：${todayStats.grade}`,
    `- **有效专注**：${formatHoursShort(todayStats.focusMinutes)}`,
    `- **完成任务**：${todayStats.doneCount} / ${todayStats.totalCount} (${todayStats.completionRate}%)`,
    '',
    '## 今日完成清单',
  ];

  if (todayStats.completedToday.length === 0) {
    lines.push('- 今日暂无已完成任务');
  } else {
    for (const task of todayStats.completedToday) {
      const time = task.completedAt ? formatTimeHHMM(task.completedAt) : '--:--';
      const proj = task.projectId ? projMap.get(task.projectId) ?? '' : task.isQuickWin ? 'Quick Win' : '日常';
      lines.push(`- \`${time}\` ${task.title}${proj ? `（${proj}）` : ''}`);
    }
  }

  if (review && (review.winNote || review.blockerNote || review.nextStepNote)) {
    lines.push('', '## 晚间复盘');
    if (review.winNote) lines.push(`- **最有进展**：${review.winNote}`);
    if (review.blockerNote) lines.push(`- **卡点复盘**：${review.blockerNote}`);
    if (review.nextStepNote) lines.push(`- **明日首步**：${review.nextStepNote}`);
  }

  return lines.join('\n');
}

export function buildIcsExport(tasks: Task[]): string {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Sandglass//Workbench 2.0//CN',
  ];
  for (const t of tasks) {
    const date = t.scheduledDate ?? t.dueDate;
    if (!date) continue;
    const compactDate = date.replace(/-/g, '');
    lines.push('BEGIN:VEVENT');
    lines.push(`UID:${t.id}@sandglass.local`);
    if (t.scheduledStart) {
      const startTime = t.scheduledStart.replace(':', '') + '00';
      const endTime = (t.scheduledEnd ?? t.scheduledStart).replace(':', '') + '00';
      lines.push(`DTSTART:${compactDate}T${startTime}`);
      lines.push(`DTEND:${compactDate}T${endTime}`);
    } else {
      lines.push(`DTSTART;VALUE=DATE:${compactDate}`);
    }
    lines.push(`SUMMARY:${t.title.replace(/\n/g, ' ')}`);
    if (t.notes) lines.push(`DESCRIPTION:${t.notes.replace(/\n/g, '\\n')}`);
    lines.push('END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}

/**
 * Renders a crisp 2x HiDPI PNG Daily Artifact Receipt Card directly on an offscreen Canvas.
 */
export function renderDailyArtifactPng(
  todayStats: TodayStats,
  review: DailyReview | undefined,
  motif: MotifKey,
): string {
  const m = MOTIFS[motif];
  const width = 880;
  const height = 1080;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  // Obsidian gradient background
  const bg = ctx.createLinearGradient(0, 0, width, height);
  bg.addColorStop(0, '#0B1220');
  bg.addColorStop(0.55, '#101B33');
  bg.addColorStop(1, '#0F2347');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Subtle cobalt radial glow
  const glow = ctx.createRadialGradient(width * 0.82, height * 0.14, 10, width * 0.82, height * 0.14, 340);
  glow.addColorStop(0, 'rgba(59, 130, 246, 0.34)');
  glow.addColorStop(1, 'rgba(59, 130, 246, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);

  const pad = 64;

  // Header
  ctx.fillStyle = '#F8FAFC';
  ctx.font = '700 32px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  ctx.fillText(m.artifactTitle, pad, 96);

  ctx.fillStyle = '#93C5FD';
  ctx.font = '600 20px "SF Mono", Menlo, monospace';
  ctx.fillText(`${m.english.toUpperCase()} LOG #${todayStats.todayDate}`, pad, 132);

  // Grade pill
  ctx.fillStyle = 'rgba(59, 130, 246, 0.28)';
  roundRect(ctx, width - pad - 156, 66, 156, 48, 24);
  ctx.fill();
  ctx.fillStyle = '#DBEAFE';
  ctx.font = '700 22px -apple-system, "PingFang SC", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`推进评级 ${todayStats.grade}`, width - pad - 78, 98);
  ctx.textAlign = 'left';

  // Dashed divider
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
  ctx.setLineDash([8, 8]);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(pad, 168);
  ctx.lineTo(width - pad, 168);
  ctx.stroke();
  ctx.setLineDash([]);

  // Big Metrics
  ctx.fillStyle = '#CBD5E1';
  ctx.font = '500 20px -apple-system, "PingFang SC", sans-serif';
  ctx.fillText('今日有效沉淀', pad, 224);
  ctx.fillText('已完成任务', width / 2 + 20, 224);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 68px -apple-system, "SF Pro Display", sans-serif';
  ctx.fillText(formatHoursShort(todayStats.focusMinutes), pad, 302);
  ctx.fillText(`${todayStats.doneCount} / ${todayStats.totalCount}`, width / 2 + 20, 302);

  // Strata bar
  const barY = 342;
  const barW = width - pad * 2;
  const barH = 22;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
  roundRect(ctx, pad, barY, barW, barH, 11);
  ctx.fill();

  let curX = pad;
  const segColors = ['#3B82F6', '#94A3B8', '#38BDF8', '#10B981'];
  todayStats.strata.forEach((seg, idx) => {
    const segW = Math.max(8, (barW * seg.percent) / 100);
    ctx.fillStyle = segColors[idx % segColors.length];
    roundRect(ctx, curX, barY, Math.min(segW, pad + barW - curX), barH, 6);
    ctx.fill();
    curX += segW + 4;
  });

  // Completed items stream
  ctx.fillStyle = '#93C5FD';
  ctx.font = '600 18px -apple-system, "PingFang SC", sans-serif';
  ctx.fillText('时间账本', pad, 418);

  let y = 464;
  const items = todayStats.completedToday.slice(0, 7);
  if (items.length === 0) {
    ctx.fillStyle = '#94A3B8';
    ctx.font = '400 22px -apple-system, "PingFang SC", sans-serif';
    ctx.fillText('今天还在蓄力中，完成第一项任务即可落沙。', pad, y);
  } else {
    for (const t of items) {
      const time = t.completedAt ? formatTimeHHMM(t.completedAt) : '--:--';
      ctx.fillStyle = '#93C5FD';
      ctx.font = '600 20px "SF Mono", Menlo, monospace';
      ctx.fillText(time, pad, y);

      ctx.fillStyle = '#F8FAFC';
      ctx.font = '500 22px -apple-system, "PingFang SC", sans-serif';
      const title = t.title.length > 26 ? `${t.title.slice(0, 26)}…` : t.title;
      ctx.fillText(title, pad + 92, y);

      ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(pad, y + 18);
      ctx.lineTo(width - pad, y + 18);
      ctx.stroke();
      y += 56;
    }
  }

  // Reflection quote box
  const quoteText =
    review?.winNote?.trim() ||
    review?.nextStepNote?.trim() ||
    '每一次专注都在为长期目标叠加真实沙层。';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
  roundRect(ctx, pad, height - 210, width - pad * 2, 114, 16);
  ctx.fill();

  ctx.fillStyle = '#E2E8F0';
  ctx.font = '500 21px -apple-system, "PingFang SC", sans-serif';
  wrapText(ctx, `「${quoteText}」`, pad + 26, height - 160, width - pad * 2 - 52, 32);

  // Footer
  ctx.fillStyle = '#64748B';
  ctx.font = '500 17px "SF Mono", Menlo, monospace';
  ctx.fillText('GENERATED LOCALLY BY SANDGLASS · MACOS WORKBENCH', pad, height - 46);

  return canvas.toDataURL('image/png');
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
) {
  let line = '';
  let curY = y;
  for (const ch of text) {
    const test = line + ch;
    if (ctx.measureText(test).width > maxWidth && line.length > 0) {
      ctx.fillText(line, x, curY);
      line = ch;
      curY += lineHeight;
    } else {
      line = test;
    }
  }
  if (line) ctx.fillText(line, x, curY);
}
