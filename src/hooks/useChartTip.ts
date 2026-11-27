import { useCallback, useRef, useState } from 'react';

/**
 * 图表悬停浮层：跟随指针，靠近右边缘时自动翻到左侧，不会被容器裁掉。
 * 用法：容器加 ref={tip.ref} 且 position: relative；元素 onMouseMove={(e) => tip.show(e, data)}。
 */
export function useChartTip<T>() {
  const ref = useRef<HTMLDivElement>(null);
  const [tip, setTip] = useState<{ x: number; y: number; w: number; data: T } | null>(null);
  const show = useCallback((e: React.MouseEvent, data: T) => {
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    setTip({ x: e.clientX - r.left, y: e.clientY - r.top, w: r.width, data });
  }, []);
  const hide = useCallback(() => setTip(null), []);
  return { ref, tip, show, hide };
}

