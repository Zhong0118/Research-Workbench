/**
 * 项目色槽：项目只记录「第几号色」（var(--proj-N)），具体色值由当前主题提供，
 * 这样同一个项目在流沙 / 潮汐 / 星轨下都与主题协调。用户自定义的十六进制色值原样保留。
 */
export const PROJECT_COLOR_SLOTS = [1, 2, 3, 4, 5, 6].map((n) => `var(--proj-${n})`);

/** v2 早期的预设色 → 色槽 */
const LEGACY_PRESETS: Record<string, number> = {
  '#2563EB': 1,
  '#0F172A': 2,
  '#0369A1': 3,
  '#047857': 4,
  '#4F46E5': 5,
};

export function normalizeProjectColor(color: string | undefined | null): string {
  if (!color) return PROJECT_COLOR_SLOTS[0];
  const slot = LEGACY_PRESETS[color.toUpperCase()];
  return slot ? PROJECT_COLOR_SLOTS[slot - 1] : color;
}

/** Canvas 等无法直接使用 CSS 变量的场景：解析为当前主题下的实际色值 */
export function resolveCssColor(value: string, el: Element | null = typeof document !== 'undefined' ? document.documentElement : null): string {
  const m = /^var\((--[\w-]+)(?:\s*,\s*([^)]+))?\)$/.exec(value.trim());
  if (!m || !el) return value;
  const resolved = getComputedStyle(el).getPropertyValue(m[1]).trim();
  return resolved || m[2]?.trim() || '#888888';
}
