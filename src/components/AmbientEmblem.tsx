import { useEffect, useRef } from 'react';
import type { MotifKey } from '../domain/types';

export function MotifIcon({ motif, size = 16, className = '' }: { motif: MotifKey; size?: number; className?: string }) {
  if (motif === 'tide') {
    return (
      <svg width={size} height={size} viewBox="0 0 16 16" fill="currentColor" className={className}>
        <rect x="1" y="5" width="3" height="2" />
        <rect x="4" y="4" width="3" height="2" />
        <rect x="7" y="5" width="3" height="2" />
        <rect x="10" y="6" width="3" height="2" />
        <rect x="13" y="5" width="2" height="2" />
        <rect x="1" y="10" width="3" height="2" />
        <rect x="4" y="9" width="3" height="2" />
        <rect x="7" y="10" width="3" height="2" />
        <rect x="10" y="11" width="3" height="2" />
        <rect x="13" y="10" width="2" height="2" />
      </svg>
    );
  }
  if (motif === 'meridian') {
    return (
      <svg width={size} height={size} viewBox="0 0 16 16" fill="currentColor" className={className}>
        <rect x="6" y="6" width="4" height="4" />
        <rect x="2" y="2" width="2" height="2" opacity="0.45" />
        <rect x="12" y="2" width="2" height="2" />
        <rect x="2" y="12" width="2" height="2" opacity="0.45" />
        <rect x="12" y="12" width="2" height="2" opacity="0.45" />
        <rect x="7" y="1" width="2" height="2" opacity="0.55" />
        <rect x="7" y="13" width="2" height="2" opacity="0.55" />
        <rect x="1" y="7" width="2" height="2" opacity="0.55" />
        <rect x="13" y="7" width="2" height="2" opacity="0.55" />
      </svg>
    );
  }
  // Crisp micro-pixel hourglass icon
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="currentColor" className={className}>
      <rect x="3" y="1" width="10" height="2" />
      <rect x="3" y="13" width="10" height="2" />
      <rect x="4" y="3" width="2" height="2" />
      <rect x="10" y="3" width="2" height="2" />
      <rect x="5" y="5" width="2" height="2" />
      <rect x="9" y="5" width="2" height="2" />
      <rect x="7" y="7" width="2" height="2" />
      <rect x="5" y="9" width="2" height="2" />
      <rect x="9" y="9" width="2" height="2" />
      <rect x="4" y="11" width="2" height="2" />
      <rect x="10" y="11" width="2" height="2" />
      <rect x="7" y="11" width="2" height="2" opacity="0.85" />
    </svg>
  );
}

interface AmbientEmblemProps {
  motif: MotifKey;
  progress: number; // 0..1
  running: boolean;
  burstTick: number;
  size?: number;
  surface?: 'light' | 'dark';
  reducedMotion?: boolean;
}

/**
 * Discrete pixel-grid cellular automata centerpiece:
 * - sandglass: real discrete falling sand grains + angle-of-repose sand pile inside crisp pixel hourglass
 * - tide: stepped pixel wave matrix inside a dotted porthole
 * - meridian: quantized dot-matrix orbital radar
 */
export function AmbientEmblem({
  motif,
  progress,
  running,
  burstTick,
  size = 96,
  surface = 'light',
  reducedMotion = false,
}: AmbientEmblemProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const burstUntilRef = useRef(0);
  // 进度与运行态每秒都会变：放进 ref 由渲染循环读取，避免每秒销毁重建循环导致粒子与轨道复位“跳帧”
  const progressRef = useRef(progress);
  const runningRef = useRef(running);
  progressRef.current = progress;
  runningRef.current = running;

  useEffect(() => {
    if (burstTick > 0) {
      burstUntilRef.current = performance.now() + 1400;
    }
  }, [burstTick]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const cols = 26;
    const rows = 30;
    const cell = Math.max(2, Math.floor(size / cols));
    const width = cols * cell;
    const height = rows * cell;
    const dpr = Math.min(window.devicePixelRatio || 2, 2);

    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = false;

    const isLight = surface === 'light';
    const readProgress = () => Math.max(0.14, Math.min(0.92, progressRef.current));

    // Helper: hourglass horizontal half-width at grid row y (inner cavity: y = 3..26)
    const halfWidthAtRow = (y: number): number => {
      if (y <= 2 || y >= 27) return 0;
      const mid = 14.5;
      const dist = Math.abs(y - mid);
      if (dist <= 1.2) return 1;
      if (dist <= 3.2) return 2;
      if (dist <= 5.2) return 4;
      if (dist <= 7.2) return 6;
      if (dist <= 9.2) return 8;
      return 9;
    };

    // Falling pixel droplets in the lower stream
    const cx = Math.floor(cols / 2);
    const fallingGrains = Array.from({ length: 7 }, (_, idx) => ({
      x: cx + (idx % 2 === 0 ? -1 : 0),
      y: 15 + idx * 1.6,
      shade: idx % 3,
    }));

    // Stepped pixel bubbles for Tide
    const tideBubbles = Array.from({ length: 6 }, (_, i) => ({
      x: 7 + ((i * 5) % 12),
      y: 22 - (i % 4) * 2,
    }));

    const sandPalette = isLight
      ? ['#1D4ED8', '#2563EB', '#3B82F6', '#60A5FA']
      : ['#2563EB', '#3B82F6', '#60A5FA', '#93C5FD'];

    const capColor = isLight ? '#0F172A' : '#E2E8F0';
    const wallColor = isLight ? 'rgba(15, 23, 42, 0.24)' : 'rgba(148, 163, 184, 0.36)';
    const gridDotColor = isLight ? 'rgba(15, 23, 42, 0.055)' : 'rgba(148, 163, 184, 0.08)';

    const putPixel = (gx: number, gy: number, color: string, inset = 0.45) => {
      ctx.fillStyle = color;
      const s = Math.max(1, cell - inset * 2);
      ctx.fillRect(Math.round(gx * cell + inset), Math.round(gy * cell + inset), Math.round(s), Math.round(s));
    };

    let tick = 0;
    let lastStep = 0;
    let rafId = 0;

    const drawSandglass = (now: number) => {
      const isBurst = now < burstUntilRef.current;
      const clampedProgress = readProgress();

      // Faint background dot matrix inside emblem box
      for (let y = 1; y < rows - 1; y += 2) {
        for (let x = 1; x < cols - 1; x += 2) {
          putPixel(x, y, gridDotColor, cell * 0.36);
        }
      }

      // Top & bottom satin caps (2 pixel rows thick)
      for (let x = 3; x <= cols - 4; x += 1) {
        putPixel(x, 1, capColor, 0.2);
        putPixel(x, 2, capColor, 0.2);
        putPixel(x, 27, capColor, 0.2);
        putPixel(x, 28, capColor, 0.2);
      }

      // Crisp pixel hourglass silhouette walls
      for (let y = 3; y <= 26; y += 1) {
        const hw = halfWidthAtRow(y);
        putPixel(cx - hw - 1, y, wallColor, 0.3);
        putPixel(cx + hw, y, wallColor, 0.3);
      }

      // Upper chamber sand (shrinks as progress grows)
      const topFillRows = Math.max(2, Math.round((1 - clampedProgress * 0.72) * 9));
      const topStartRow = 14 - topFillRows;
      for (let y = topStartRow; y <= 13; y += 1) {
        const hw = halfWidthAtRow(y);
        for (let x = cx - hw; x < cx + hw; x += 1) {
          // Slight center funnel dip on top surface
          if (y === topStartRow && Math.abs(x - (cx - 0.5)) <= 1.5 && topFillRows > 3) continue;
          const shadeIdx = (x + y * 3) % sandPalette.length;
          putPixel(x, y, sandPalette[shadeIdx], 0.35);
        }
      }

      // Bottom chamber piled dune with natural 45° angle-of-repose
      const duneHeight = Math.max(3, Math.round(2 + clampedProgress * 8.5));
      const baseRow = 26;
      for (let dy = 0; dy < duneHeight; dy += 1) {
        const y = baseRow - dy;
        const maxHw = halfWidthAtRow(y);
        const coneHw = Math.min(maxHw, Math.max(1, Math.round((duneHeight - dy) * 1.18)));
        for (let x = cx - coneHw; x < cx + coneHw; x += 1) {
          const layerShade = dy > duneHeight - 2 ? 3 : dy > duneHeight * 0.5 ? 2 : dy > 2 ? 1 : 0;
          const jitter = (x * 7 + y * 3) % 5 === 0 ? Math.min(3, layerShade + 1) : layerShade;
          putPixel(x, y, sandPalette[jitter], 0.35);
        }
      }

      // Active falling pixel grains through neck
      const landingRow = baseRow - duneHeight + 1;
      for (const g of fallingGrains) {
        const gy = Math.floor(g.y);
        if (gy >= 14 && gy < landingRow) {
          putPixel(g.x, gy, isBurst ? '#93C5FD' : sandPalette[g.shade + 1], 0.35);
        }
      }

      // Burst extra splash pixels near mound peak
      if (isBurst) {
        const spread = (tick % 4) + 1;
        putPixel(cx - spread, Math.max(16, landingRow - 2), '#60A5FA', 0.3);
        putPixel(cx + spread - 1, Math.max(16, landingRow - 2), '#3B82F6', 0.3);
      }
    };

    const drawTide = () => {
      const clampedProgress = readProgress();
      const centerX = cols / 2 - 0.5;
      const centerY = rows / 2 - 0.5;
      const radius = 10.5;
      const waterLevel = centerY + radius - clampedProgress * (radius * 1.75);

      for (let y = 2; y < rows - 2; y += 1) {
        for (let x = 2; x < cols - 2; x += 1) {
          const dist = Math.hypot(x - centerX, y - centerY);
          if (Math.abs(dist - radius) <= 0.7) {
            putPixel(x, y, wallColor, 0.35);
          } else if (dist < radius - 0.5) {
            const wave = Math.sin(x * 0.45 + tick * 0.38) * 1.1;
            if (y >= waterLevel + wave) {
              const depth = Math.min(3, Math.floor((y - (waterLevel + wave)) / 3));
              const colors = isLight
                ? ['#38BDF8', '#0EA5E9', '#0284C7', '#0369A1']
                : ['#7DD3FC', '#38BDF8', '#0284C7', '#075985'];
              putPixel(x, y, colors[depth], 0.35);
            } else if ((x + y) % 2 === 0) {
              putPixel(x, y, gridDotColor, cell * 0.34);
            }
          }
        }
      }

      for (const b of tideBubbles) {
        const dist = Math.hypot(b.x - centerX, b.y - centerY);
        if (dist < radius - 1.5 && b.y > waterLevel + 1) {
          putPixel(b.x, b.y, '#E0F2FE', 0.4);
        }
      }
    };

    const drawMeridian = () => {
      const centerX = cols / 2 - 0.5;
      const centerY = rows / 2 - 0.5;

      // Dotted pixel radar ring
      for (let a = 0; a < 24; a += 1) {
        const rad = (a / 24) * Math.PI * 2;
        const rx = Math.round(centerX + Math.cos(rad) * 10);
        const ry = Math.round(centerY + Math.sin(rad) * 10);
        putPixel(rx, ry, a % 2 === 0 ? wallColor : gridDotColor, 0.38);
      }

      // Crosshair ticks
      for (let d = -6; d <= 6; d += 2) {
        putPixel(Math.round(centerX + d), Math.round(centerY), gridDotColor, 0.38);
        putPixel(Math.round(centerX), Math.round(centerY + d), gridDotColor, 0.38);
      }

      // Core 3x3 pixel planet
      for (let dy = -1; dy <= 1; dy += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          const isEdge = Math.abs(dx) === 1 && Math.abs(dy) === 1;
          putPixel(
            Math.round(centerX + dx),
            Math.round(centerY + dy),
            isEdge ? sandPalette[2] : sandPalette[0],
            0.25,
          );
        }
      }

      // Orbiting pixel satellite + 4-dot stepped trail
      const angle = tick * (runningRef.current ? 0.24 : 0.09);
      for (let t = 4; t >= 0; t -= 1) {
        const a = angle - t * 0.24;
        const ox = Math.cos(a) * 9.5;
        const oy = Math.sin(a) * 5.0;
        const rotX = ox * Math.cos(-0.45) - oy * Math.sin(-0.45);
        const rotY = ox * Math.sin(-0.45) + oy * Math.cos(-0.45);
        putPixel(
          Math.round(centerX + rotX),
          Math.round(centerY + rotY),
          t === 0 ? capColor : sandPalette[Math.min(3, 4 - t)],
          t === 0 ? 0.15 : 0.4,
        );
      }
    };

    const stepPhysics = (now: number) => {
      const isBurst = now < burstUntilRef.current;
      const running = runningRef.current;
      const clampedProgress = readProgress();
      tick += 1;

      const landingRow = 26 - Math.max(3, Math.round(2 + clampedProgress * 8.5)) + 1;
      for (const g of fallingGrains) {
        g.y += isBurst ? 1.5 : running ? 1 : 0.45;
        if (g.y >= landingRow) {
          g.y = 14;
          g.x = cx + (Math.random() > 0.5 ? -1 : 0);
        }
      }

      for (const b of tideBubbles) {
        b.y -= running ? 1 : 0.5;
        if (b.y < 14) {
          b.y = 23;
          b.x = 7 + Math.floor(Math.random() * 12);
        }
      }
    };

    const render = (now: number) => {
      // Crisp discrete frame rate (~12fps running, ~5fps idle) for intentional micro-pixel rhythm
      // 减少动态效果：不推进物理，仅每秒按最新进度重绘静帧
      const interval = reducedMotion ? 1000 : now < burstUntilRef.current ? 55 : runningRef.current ? 85 : 190;
      if (lastStep === 0 || now - lastStep >= interval) {
        if (!reducedMotion && lastStep !== 0) {
          stepPhysics(now);
        }
        lastStep = now;
        ctx.clearRect(0, 0, width, height);
        if (motif === 'tide') drawTide();
        else if (motif === 'meridian') drawMeridian();
        else drawSandglass(now);
      }

      rafId = window.requestAnimationFrame(render);
    };

    rafId = window.requestAnimationFrame(render);
    return () => window.cancelAnimationFrame(rafId);
  }, [motif, size, surface, reducedMotion]);

  const cols = 26;
  const rows = 30;
  const cell = Math.max(2, Math.floor(size / cols));

  return (
    <canvas
      ref={canvasRef}
      className="pixel-canvas"
      style={{ width: cols * cell, height: rows * cell, display: 'block' }}
      aria-hidden="true"
    />
  );
}
