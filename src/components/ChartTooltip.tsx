import type { ReactNode } from 'react';

/** 图表悬停浮层：跟随指针（配合 hooks/useChartTip），靠近右边缘时自动翻到左侧 */

export function ChartTooltip({
  x,
  y,
  containerWidth,
  title,
  children,
}: {
  x: number;
  y: number;
  containerWidth: number;
  title: ReactNode;
  children: ReactNode;
}) {
  const flip = x > containerWidth * 0.62;
  return (
    <div
      role="tooltip"
      className="pointer-events-none absolute z-30 min-w-[150px] max-w-[240px] rounded-[var(--radius-md)] px-3 py-2 text-[11.5px]"
      style={{
        left: x,
        top: y,
        transform: `translate(${flip ? 'calc(-100% - 14px)' : '14px'}, -50%)`,
        background: 'var(--bg-popover)',
        border: '1px solid var(--hairline-strong)',
        boxShadow: 'var(--shadow-float)',
        color: 'var(--ink-primary)',
      }}
    >
      <div className="num mb-1 font-semibold">{title}</div>
      <div className="flex flex-col gap-0.5" style={{ color: 'var(--ink-secondary)' }}>
        {children}
      </div>
    </div>
  );
}

export function TipRow({ label, value, color }: { label: ReactNode; value: ReactNode; color?: string }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="flex min-w-0 items-center gap-1.5">
        {color && <span className="h-1.5 w-1.5 shrink-0 rounded-[var(--radius-dot)]" style={{ background: color }} />}
        <span className="truncate">{label}</span>
      </span>
      <span className="num shrink-0 font-semibold" style={{ color: 'var(--ink-primary)' }}>
        {value}
      </span>
    </div>
  );
}
