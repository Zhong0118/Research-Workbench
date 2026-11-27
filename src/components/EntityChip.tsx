import { AlertCircle, Flag, PackageCheck } from 'lucide-react';

/**
 * 三类对象的统一视觉语汇（全应用一致）：
 * - 阶段 / 里程碑：旗帜 + 项目色描边（空心）——「在时间线上的哪一段」
 * - 交付物：包裹 + 中性实底——「最终要交出去的东西」
 * - 任务：卡片 / 勾选本身，不另加标签
 * 优先级用危险色 + 感叹号，避免与阶段标签撞色。
 */
export function MilestoneChip({ label, color, title }: { label: string; color: string; title?: string }) {
  return (
    <span
      title={title ?? `阶段：${label}`}
      className="inline-flex min-w-0 items-center gap-1 rounded-[var(--radius-sm)] px-1.5 py-[1px] text-[11px] font-semibold"
      style={{
        color: `color-mix(in srgb, ${color} 78%, var(--ink-primary))`,
        border: `1px solid color-mix(in srgb, ${color} 55%, transparent)`,
      }}
    >
      <Flag size={10} strokeWidth={2.4} className="shrink-0" />
      <span className="truncate">{label}</span>
    </span>
  );
}

export function DeliverableChip({ label, title }: { label: string; title?: string }) {
  return (
    <span
      title={title ?? `交付物：${label}`}
      className="inline-flex min-w-0 items-center gap-1 rounded-[var(--radius-sm)] px-1.5 py-[1px] text-[11px] font-medium"
      style={{ background: 'var(--badge-bg)', color: 'var(--ink-secondary)' }}
    >
      <PackageCheck size={11} className="shrink-0" />
      <span className="truncate">{label}</span>
    </span>
  );
}

export function PriorityMark() {
  return (
    <span
      title="高优先级"
      className="inline-flex items-center gap-0.5 rounded-[var(--radius-sm)] px-1 py-[1px] text-[11px] font-semibold"
      style={{ background: 'var(--danger-soft)', color: 'var(--danger)' }}
    >
      <AlertCircle size={10} strokeWidth={2.6} />
      高优
    </span>
  );
}
