import { useEffect, useMemo, useRef } from 'react';
import type { MotifKey } from '../../domain/types';
import { resolveCssColor } from '../../domain/projectColors';
import { createEngine, DotCanvas, HERO_PALETTES, type HeroEngine, type Satellite } from './engines';

/** 跨挂载复用的引擎实例：首页意境态 / 推进态切换时沙粒、卫星相位不复位 */
const engineCache = new Map<string, HeroEngine>();

function getEngine(motif: MotifKey, persistKey?: string): HeroEngine {
  if (!persistKey) return createEngine(motif);
  const key = `${motif}:${persistKey}`;
  let e = engineCache.get(key);
  if (!e) {
    e = createEngine(motif);
    engineCache.set(key, e);
  }
  return e;
}

export interface HeroSceneProps {
  motif: MotifKey;
  appearance: 'light' | 'dark';
  /** 0..1 今日投入 / 目标 */
  progress: number;
  running: boolean;
  /** 每次变化（>0）触发一次主题化完成反馈 */
  burstTick?: number;
  /** 星轨卫星：每个活跃项目一颗；颜色可为 CSS 变量 */
  satellites?: Array<Omit<Satellite, 'color'> & { color: string }>;
  reducedMotion?: boolean;
  /** 相同 key 的实例共享引擎状态 */
  persistKey?: string;
  className?: string;
  label?: string;
}

/**
 * 主题主视觉：方形点阵画布，尺寸随容器自适应。
 * 渲染循环只依赖主题与引擎，进度 / 运行态 / 卫星数据经 ref 读取，数据每秒变化不会重建循环。
 */
export function HeroScene({
  motif,
  appearance,
  progress,
  running,
  burstTick = 0,
  satellites = [],
  reducedMotion = false,
  persistKey,
  className = '',
  label,
}: HeroSceneProps) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engine = useMemo(() => getEngine(motif, persistKey), [motif, persistKey]);

  const inputRef = useRef({ progress, running });
  inputRef.current = { progress, running };

  const satKey = JSON.stringify(satellites);
  const satRef = useRef<Satellite[]>([]);
  useEffect(() => {
    const parsed = JSON.parse(satKey) as Satellite[];
    satRef.current = parsed.map((s) => ({ ...s, color: resolveCssColor(s.color) }));
  }, [satKey, motif, appearance]);

  const lastBurst = useRef(burstTick);
  useEffect(() => {
    if (burstTick > 0 && burstTick !== lastBurst.current) engine.burst();
    lastBurst.current = burstTick;
  }, [burstTick, engine]);

  useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    if (!wrap || !canvas) return;
    const dc = new DotCanvas(canvas);
    const palette = HERO_PALETTES[motif][appearance];
    let css = 0;
    let visible = true;
    const measure = () => {
      // 用布局尺寸而非 getBoundingClientRect：共享元素形变时外层带 transform，不能把缩放算进画布分辨率
      css = Math.min(wrap.clientWidth, wrap.clientHeight);
      dc.resize(css, Math.min(2, window.devicePixelRatio || 1));
      canvas.style.width = `${css}px`;
      canvas.style.height = `${css}px`;
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(wrap);
    const io = new IntersectionObserver((entries) => {
      visible = entries.some((e) => e.isIntersecting);
    });
    io.observe(wrap);

    let raf = 0;
    let last = 0;
    const frozenT = 12.3;
    const render = (now: number) => {
      raf = requestAnimationFrame(render);
      const interval = reducedMotion ? 1000 : 33;
      if (!visible || css < 8 || now - last < interval) return;
      last = now;
      // 布局过渡期间容器尺寸在变，逐帧对齐
      const size = Math.min(wrap.clientWidth, wrap.clientHeight);
      if (Math.abs(size - css) > 0.5) {
        css = size;
        dc.resize(css, Math.min(2, window.devicePixelRatio || 1));
        canvas.style.width = `${css}px`;
        canvas.style.height = `${css}px`;
      }
      engine.draw(dc, reducedMotion ? frozenT : now / 1000, {
        running: inputRef.current.running,
        progress: inputRef.current.progress,
        palette,
        satellites: satRef.current,
      });
    };
    raf = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
    };
  }, [appearance, engine, motif, reducedMotion]);

  return (
    <div ref={wrapRef} className={`relative flex items-center justify-center ${className}`} role="img" aria-label={label}>
      <canvas ref={canvasRef} className="pixel-canvas block" />
    </div>
  );
}
