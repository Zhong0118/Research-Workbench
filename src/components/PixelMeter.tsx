interface Segment {
  percent: number;
  color: string;
  label?: string;
}

interface PixelMeterProps {
  blocks?: number;
  height?: number;
  value?: number; // 0..100 for single-color progress
  color?: string;
  segments?: Segment[]; // multi-segment mode
  emptyColor?: string;
}

/**
 * Crisp discrete segmented pixel-block meter replacing generic smooth progress bars.
 */
export function PixelMeter({
  blocks = 20,
  height = 8,
  value = 0,
  color = 'var(--accent)',
  segments,
  emptyColor = 'var(--heat-0)',
}: PixelMeterProps) {
  const fills: string[] = [];

  if (segments && segments.length > 0) {
    for (const seg of segments) {
      const count = Math.round((Math.max(0, seg.percent) / 100) * blocks);
      for (let i = 0; i < count && fills.length < blocks; i += 1) {
        fills.push(seg.color);
      }
    }
  } else {
    const filled = Math.round((Math.max(0, Math.min(100, value)) / 100) * blocks);
    for (let i = 0; i < filled; i += 1) {
      fills.push(color);
    }
  }

  while (fills.length < blocks) {
    fills.push(emptyColor);
  }

  return (
    <div
      className="grid w-full gap-[2.5px]"
      style={{ gridTemplateColumns: `repeat(${blocks}, minmax(0, 1fr))` }}
      aria-hidden="true"
    >
      {fills.map((bg, idx) => (
        <span
          key={idx}
          className="block rounded-[var(--radius-dot)] transition-colors duration-150"
          style={{ height, background: bg }}
        />
      ))}
    </div>
  );
}
