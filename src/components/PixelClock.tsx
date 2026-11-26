const GLYPHS: Record<string, string[]> = {
  '0': ['01110', '10001', '10011', '10101', '11001', '10001', '01110'],
  '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  '2': ['01110', '10001', '00001', '00110', '01000', '10000', '11111'],
  '3': ['11110', '00001', '00001', '01110', '00001', '00001', '11110'],
  '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  '5': ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
  '6': ['01110', '10000', '11110', '10001', '10001', '10001', '01110'],
  '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  '8': ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  '9': ['01110', '10001', '10001', '01111', '00001', '00010', '01100'],
  ':': ['00', '00', '11', '00', '11', '00', '00'],
};

interface PixelClockProps {
  value: string; // e.g. "25:00"
  dotSize?: number;
  gap?: number;
  activeColor?: string;
  colonColor?: string;
  inactiveColor?: string;
  running?: boolean;
  /** 点的圆角比例：0 方点（流沙），0.5 圆点（潮汐 / 星轨） */
  round?: number;
}

/**
 * Crisp 5x7 dot-matrix hardware LED readout for timers (Nothing OS / Braun aesthetic).
 * Pure inline SVG — razor sharp at any DPI with zero external font dependencies.
 */
export function PixelClock({
  value,
  dotSize = 4.5,
  gap = 1.5,
  activeColor = 'var(--ink-primary)',
  colonColor = 'var(--accent)',
  inactiveColor = 'var(--dot-inactive)',
  running = false,
  round = 0.16,
}: PixelClockProps) {
  const chars = value.split('');
  const step = dotSize + gap;
  const charGap = step * 1.15;

  let cursorX = 0;
  const positioned = chars.map((ch) => {
    const grid = GLYPHS[ch] ?? GLYPHS['0'];
    const cols = grid[0].length;
    const x0 = cursorX;
    cursorX += cols * step + charGap;
    return { ch, grid, cols, x0 };
  });

  const totalW = Math.max(10, cursorX - charGap);
  const totalH = 7 * step - gap;

  return (
    <svg
      width={totalW}
      height={totalH}
      viewBox={`0 0 ${totalW} ${totalH}`}
      role="img"
      aria-label={value}
      className="block shrink-0 select-none"
    >
      {positioned.map((item, cIdx) =>
        item.grid.map((rowStr, rIdx) =>
          rowStr.split('').map((bit, colIdx) => {
            const on = bit === '1';
            const isColon = item.ch === ':';
            if (!on && isColon) return null;
            return (
              <rect
                key={`${cIdx}-${rIdx}-${colIdx}`}
                x={item.x0 + colIdx * step}
                y={rIdx * step}
                width={dotSize}
                height={dotSize}
                rx={dotSize * round}
                style={{ fill: on ? (isColon ? colonColor : activeColor) : inactiveColor }}
                opacity={isColon && running ? 0.95 : 1}
              />
            );
          }),
        ),
      )}
    </svg>
  );
}
