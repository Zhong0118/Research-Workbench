import { useEffect, useRef } from 'react';
import type { MotifKey } from '../domain/types';

/**
 * 完成一件事时的小彩带：从点击位置向上喷出，受重力落下后淡出。
 * 形状随主题：流沙 = 翻转的像素方片；潮汐 = 圆泡 + 小水圈；星轨 = 四芒星 + 细流星。
 * 颜色取当前主题的强调色与项目色槽，深浅色自动适配。
 */

// 记住最近一次指针位置：彩带从「刚才点的地方」喷出；键盘触发或太久之前的点击则用屏幕上方居中
const lastPointer = { x: 0, y: 0, t: 0 };
if (typeof window !== 'undefined') {
  const remember = (e: PointerEvent) => {
    lastPointer.x = e.clientX;
    lastPointer.y = e.clientY;
    lastPointer.t = performance.now();
  };
  window.addEventListener('pointerdown', remember, { capture: true, passive: true });
  window.addEventListener('pointerup', remember, { capture: true, passive: true });
}

interface Piece {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  vr: number;
  size: number;
  color: string;
  kind: 0 | 1;
  age: number;
  life: number;
}

const PHYSICS: Record<MotifKey, { count: number; gravity: number; drag: number; speed: [number, number]; spread: number }> = {
  sandglass: { count: 42, gravity: 1500, drag: 0.9, speed: [380, 720], spread: 1.05 },
  tide: { count: 34, gravity: 520, drag: 1.6, speed: [260, 520], spread: 1.25 },
  meridian: { count: 30, gravity: 900, drag: 1.1, speed: [460, 860], spread: 0.95 },
};

function themeColors(): string[] {
  const cs = getComputedStyle(document.documentElement);
  const read = (name: string) => cs.getPropertyValue(name).trim();
  const list = [read('--accent'), read('--accent'), ...[1, 2, 3, 4, 5, 6].map((i) => read(`--proj-${i}`)), read('--warning')];
  return list.filter(Boolean);
}

function prefersReducedMotion(setting: 'system' | 'full' | 'reduce'): boolean {
  if (setting === 'reduce') return true;
  if (setting === 'full') return false;
  return typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

function drawPiece(ctx: CanvasRenderingContext2D, p: Piece, motif: MotifKey) {
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.rot);
  ctx.fillStyle = p.color;
  ctx.strokeStyle = p.color;
  const s = p.size;
  if (motif === 'sandglass') {
    // 翻转方片：用 cos 压扁一边，模拟纸片在空中翻面
    ctx.scale(1, Math.max(0.15, Math.abs(Math.cos(p.rot * 1.7))));
    ctx.fillRect(-s / 2, -s / 2, s, p.kind ? s * 0.55 : s);
  } else if (motif === 'tide') {
    ctx.beginPath();
    if (p.kind) {
      ctx.lineWidth = Math.max(1, s * 0.22);
      ctx.arc(0, 0, s * 0.75, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      ctx.arc(0, 0, s / 2, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (p.kind) {
    // 细流星：沿速度方向的短线
    ctx.rotate(Math.atan2(p.vy, p.vx) - p.rot);
    ctx.fillRect(-s * 1.6, -0.75, s * 1.6, 1.5);
  } else {
    // 四芒星
    const r = s * 0.7;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      const rr = i % 2 === 0 ? r : r * 0.32;
      ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

export function CompletionConfetti({
  tick,
  motif,
  motion,
}: {
  tick: number;
  motif: MotifKey;
  motion: 'system' | 'full' | 'reduce';
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const pieces = useRef<Piece[]>([]);
  const raf = useRef<number | null>(null);
  const lastTick = useRef(tick);
  const motifRef = useRef(motif);
  useEffect(() => {
    motifRef.current = motif;
  }, [motif]);

  useEffect(() => () => {
    if (raf.current !== null) cancelAnimationFrame(raf.current);
  }, []);

  useEffect(() => {
    if (tick === lastTick.current) return; // 首次挂载或窗口同步不放彩带
    lastTick.current = tick;
    if (prefersReducedMotion(motion)) return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    const W = window.innerWidth;
    const H = window.innerHeight;
    const recent = performance.now() - lastPointer.t < 1500;
    const ox = recent ? lastPointer.x : W / 2;
    const oy = recent ? lastPointer.y : H * 0.32;
    const cfg = PHYSICS[motifRef.current];
    const colors = themeColors();
    for (let i = 0; i < cfg.count; i++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 2 * cfg.spread;
      const v = cfg.speed[0] + Math.random() * (cfg.speed[1] - cfg.speed[0]);
      pieces.current.push({
        x: ox,
        y: oy,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        rot: Math.random() * Math.PI * 2,
        vr: (Math.random() - 0.5) * 14,
        size: 5 + Math.random() * 4,
        color: colors[Math.floor(Math.random() * colors.length)] ?? '#888',
        kind: Math.random() < 0.3 ? 1 : 0,
        age: 0,
        life: 0.95 + Math.random() * 0.55,
      });
    }

    if (raf.current !== null) return; // 已在播放：新粒子并入同一循环
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    let prev = performance.now();
    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - prev) / 1000);
      prev = now;
      const dpr = window.devicePixelRatio || 1;
      const w = window.innerWidth;
      const h = window.innerHeight;
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      const m = motifRef.current;
      const c = PHYSICS[m];
      pieces.current = pieces.current.filter((p) => {
        p.age += dt;
        if (p.age >= p.life || p.y > h + 40) return false;
        const k = Math.exp(-c.drag * dt);
        p.vx *= k;
        p.vy = p.vy * k + c.gravity * dt;
        if (m === 'tide') p.vx += Math.sin(p.age * 9 + p.rot) * 22 * dt; // 水泡左右轻摆
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.rot += p.vr * dt;
        const fade = Math.min(1, (p.life - p.age) / (p.life * 0.35));
        ctx.globalAlpha = Math.max(0, fade);
        drawPiece(ctx, p, m);
        return true;
      });
      ctx.globalAlpha = 1;
      if (pieces.current.length > 0) {
        raf.current = requestAnimationFrame(frame);
      } else {
        ctx.clearRect(0, 0, w, h);
        raf.current = null;
      }
    };
    raf.current = requestAnimationFrame(frame);
  }, [motion, tick]);

  return <canvas ref={canvasRef} aria-hidden="true" className="pointer-events-none fixed inset-0 z-[70] h-full w-full" />;
}
