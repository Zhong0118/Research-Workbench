/**
 * 高分辨率细点阵主视觉引擎（流沙 / 潮汐 / 星轨）。
 *
 * 一切都在一张方形点阵上采样绘制：每个格子要么空，要么画一个小方点（保留像素基因）。
 * 引擎状态（沙粒、气泡、卫星相位）只存在引擎实例里，与画布尺寸无关（坐标均为 [-1, 1] 归一化），
 * 因此同一个实例可以在首页意境态的大画布与推进态的小画布之间无缝延续。
 */
import type { MotifKey } from '../../domain/types';

export interface SandPalette {
  sand: [string, string, string, string];
  glass: string;
  cap: string;
  faint: string;
  spark: string;
}
export interface TidePalette {
  water: [string, string, string, string, string];
  foam: string;
  rim: string;
  mist: string;
}
export interface MeridianPalette {
  planet: [string, string, string, string, string];
  orbit: string;
  star: string;
  trail: string;
}
export type HeroPalette = SandPalette | TidePalette | MeridianPalette;

export interface Satellite {
  color: string;
  /** 0..1+，今日投入权重（决定亮度 / 尺寸） */
  weight: number;
  /** 0..1，近期活跃度（决定转速） */
  activity: number;
}

export interface HeroInput {
  running: boolean;
  /** 0..1，今日投入 / 目标 */
  progress: number;
  palette: HeroPalette;
  satellites: Satellite[];
}

const hash = (i: number, j: number) => {
  const s = Math.sin(i * 12.9898 + j * 78.233) * 43758.5453;
  return s - Math.floor(s);
};

export class DotCanvas {
  private ctx: CanvasRenderingContext2D;
  private buckets = new Map<string, Path2D>();
  size = 0;
  N = 48;
  p = 1;

  constructor(private canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d')!;
  }

  /** cssSize：CSS 像素边长；dpr：设备像素比 */
  resize(cssSize: number, dpr: number) {
    const device = Math.max(24, Math.round(cssSize * dpr));
    if (this.canvas.width !== device) {
      this.canvas.width = device;
      this.canvas.height = device;
    }
    this.size = device;
    // 约 3.4 CSS 像素一个点：大画布细腻，小画布仍可辨认
    this.N = Math.max(24, Math.min(96, Math.round(cssSize / 3.4)));
    this.p = device / this.N;
  }

  begin() {
    this.buckets.clear();
  }

  dot(i: number, j: number, color: string, scale = 0.64) {
    if (i < 0 || j < 0 || i >= this.N || j >= this.N) return;
    let path = this.buckets.get(color);
    if (!path) {
      path = new Path2D();
      this.buckets.set(color, path);
    }
    const s = this.p * Math.max(0.2, scale);
    const o = (this.p - s) / 2;
    path.rect(i * this.p + o, j * this.p + o, s, s);
  }

  end() {
    this.ctx.clearRect(0, 0, this.size, this.size);
    for (const [color, path] of this.buckets) {
      this.ctx.fillStyle = color;
      this.ctx.fill(path);
    }
  }

  u(i: number) {
    return ((i + 0.5) / this.N) * 2 - 1;
  }

  cell(u: number) {
    return Math.floor(((u + 1) / 2) * this.N);
  }
}

export interface HeroEngine {
  draw(d: DotCanvas, t: number, input: HeroInput): void;
  burst(): void;
}

// ------------------------------------------------------------------ 流沙
class SandEngine implements HeroEngine {
  private grains: Array<{ u: number; v: number; vv: number }> = [];
  private sparks: Array<{ u: number; v: number; vu: number; vv: number; life: number }> = [];
  private peak = 0.5;

  burst() {
    for (let k = 0; k < 46; k++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.4;
      const sp = 0.012 + Math.random() * 0.022;
      this.sparks.push({ u: (Math.random() - 0.5) * 0.06, v: this.peak - 0.02, vu: Math.cos(a) * sp, vv: Math.sin(a) * sp, life: 1 });
    }
  }

  draw(d: DotCanvas, t: number, input: HeroInput) {
    const pal = input.palette as SandPalette;
    const p = Math.max(0.04, Math.min(0.96, input.progress));
    const N = d.N;
    const w = (v: number) => {
      const a = Math.abs(v);
      if (a > 0.84) return 0;
      return 0.055 + 0.53 * Math.pow(a / 0.84, 0.82);
    };
    const topSurf = -0.8 + p * 0.74;
    const peakH = 0.05 + p * 0.62;
    const pile = (u: number) => 0.84 - peakH + Math.abs(u) * 0.95;
    const cellW = 2 / N;
    this.peak = 0.84 - peakH;

    d.begin();
    for (let j = 0; j < N; j++) {
      const v = d.u(j);
      const av = Math.abs(v);
      const wv = w(v);
      for (let i = 0; i < N; i++) {
        const u = d.u(i);
        const au = Math.abs(u);
        if (av >= 0.86 && av < 0.93 && au < 0.64) {
          d.dot(i, j, pal.cap, 0.78);
          continue;
        }
        if (av < 0.86 && Math.abs(au - wv - cellW * 0.6) < cellW * 0.55) {
          d.dot(i, j, pal.glass, 0.52);
          continue;
        }
        if (au >= wv) {
          if ((i + j) % 4 === 0 && av < 0.95 && au < 0.95) d.dot(i, j, pal.faint, 0.4);
          continue;
        }
        let isSand = false;
        if (v < -0.025) {
          const dip = 0.07 * (1 - p) * Math.max(0, 1 - au / 0.28);
          isSand = v > topSurf + dip;
        } else if (v > 0.02) {
          isSand = v > pile(u);
        }
        if (!isSand) continue;
        const h = hash(i, j);
        const shimmer = hash(j, i) < 0.07 ? Math.floor(t * (input.running ? 6 : 2.2) + h * 9) : 0;
        const surfaceBand = v < 0 ? v - topSurf < 0.05 : v - pile(u) < 0.05;
        const tone = surfaceBand ? 0 : (Math.floor(h * 4) + shimmer) % 4;
        d.dot(i, j, pal.sand[tone], 0.7);
      }
    }

    const rate = input.running ? 2.6 : 0.7;
    if (p < 0.95) {
      const n = Math.floor(rate) + (Math.random() < rate % 1 ? 1 : 0);
      for (let k = 0; k < n; k++) this.grains.push({ u: (Math.random() - 0.5) * 0.05, v: 0, vv: 0.004 + Math.random() * 0.004 });
    }
    const g = input.running ? 0.0016 : 0.0009;
    this.grains = this.grains.filter((gr) => {
      gr.vv += g;
      gr.v += gr.vv;
      gr.u += (Math.random() - 0.5) * 0.004;
      if (gr.v > pile(gr.u) - 0.01) return false;
      d.dot(d.cell(gr.u), d.cell(gr.v), pal.sand[hash(gr.u * 99, gr.v * 77) > 0.5 ? 3 : 2], 0.72);
      return true;
    });
    this.sparks = this.sparks.filter((b) => {
      b.vv += 0.0011;
      b.u += b.vu;
      b.v += b.vv;
      b.life -= 0.012;
      if (b.life <= 0 || b.v > pile(b.u)) return false;
      d.dot(d.cell(b.u), d.cell(b.v), b.life > 0.5 ? pal.spark : pal.sand[0], 0.78);
      return true;
    });
    d.end();
  }
}

// ------------------------------------------------------------------ 潮汐
class TideEngine implements HeroEngine {
  private bubbles: Array<{ u: number; v: number; sp: number }> = [];
  private ripples: Array<{ r: number; life: number }> = [];

  burst() {
    this.ripples.push({ r: 0.02, life: 1 }, { r: -0.12, life: 1.2 });
  }

  draw(d: DotCanvas, t: number, input: HeroInput) {
    const pal = input.palette as TidePalette;
    const N = d.N;
    const p = Math.max(0.04, Math.min(0.96, input.progress));
    const R = 0.88;
    const breath = Math.sin((t * 2 * Math.PI) / 5.5);
    const level = 0.86 - p * 1.6 + 0.035 * breath;
    const amp = input.running ? 1.5 : 1;
    const surf = (u: number) =>
      level + amp * (0.032 * Math.sin(u * 5.2 + t * 1.25) + 0.018 * Math.sin(u * 11.5 - t * 2.05) + 0.008 * Math.sin(u * 23 + t * 3.3));
    const cellW = 2 / N;

    d.begin();
    for (let j = 0; j < N; j++) {
      const v = d.u(j);
      for (let i = 0; i < N; i++) {
        const u = d.u(i);
        const r = Math.hypot(u, v);
        if (Math.abs(r - R) < cellW * 0.6) {
          if ((i + j) % 2 === 0) d.dot(i, j, pal.rim, 0.55);
          continue;
        }
        if (r > R - cellW) continue;
        const sv = surf(u);
        if (v >= sv) {
          const depth = v - sv;
          if (depth < cellW * 1.2) {
            d.dot(i, j, pal.foam, 0.62);
            continue;
          }
          const caustic = Math.sin(u * 9 + t * 0.9) * Math.sin(v * 7.5 - t * 0.7 + u * 2);
          let idx = Math.min(4, Math.floor(depth * 3.2 + 0.6));
          idx = Math.max(0, Math.min(4, idx - (caustic > 0.55 ? 1 : 0)));
          let lit = false;
          for (const rp of this.ripples) {
            if (rp.r > 0 && Math.abs(Math.hypot(u, (v - level) * 1.8) - rp.r) < 0.035) lit = true;
          }
          d.dot(i, j, lit ? pal.foam : pal.water[idx], caustic > 0.55 ? 0.72 : 0.6);
        } else {
          if (hash(i, Math.floor(j + t * 0.6)) < 0.06) d.dot(i, j, pal.mist, 0.42);
          for (const rp of this.ripples) {
            if (rp.r > 0 && Math.abs(v - sv) < 0.09 && Math.abs(Math.abs(u) - rp.r) < 0.03) d.dot(i, j, pal.foam, 0.6);
          }
        }
      }
    }
    if (Math.random() < (input.running ? 0.35 : 0.12)) {
      this.bubbles.push({ u: (Math.random() - 0.5) * 1.3, v: 0.86, sp: 0.004 + Math.random() * 0.006 });
    }
    this.bubbles = this.bubbles.filter((b) => {
      b.v -= b.sp;
      b.u += Math.sin(t * 3 + b.v * 20) * 0.002;
      if (b.v < surf(b.u) + 0.03 || Math.hypot(b.u, b.v) > R - 0.05) return false;
      d.dot(d.cell(b.u), d.cell(b.v), pal.foam, 0.5);
      return true;
    });
    this.ripples = this.ripples.filter((rp) => {
      rp.r += 0.012;
      rp.life -= 0.011;
      return rp.life > 0 && rp.r < 1.1;
    });
    d.end();
  }
}

// ------------------------------------------------------------------ 星轨
interface Orbit {
  a: number;
  b: number;
  rot: number;
  phase: number;
}

class MeridianEngine implements HeroEngine {
  private stars = Array.from({ length: 70 }, () => ({
    u: Math.random() * 2 - 1,
    v: Math.random() * 2 - 1,
    ph: Math.random() * 6.28,
    sp: 0.6 + Math.random() * 1.6,
  }));
  private meteor: { u: number; v: number; life: number } | null = null;
  private flash = 0;
  /** 每颗卫星累计相位：转速变化时不跳变 */
  private angles: number[] = [];
  private lastT = 0;

  burst() {
    this.meteor = { u: -1.05, v: -0.7, life: 1 };
    this.flash = 1;
  }

  private orbit(k: number): Orbit {
    return { a: 0.46 + k * 0.12, b: 0.15 + k * 0.042, rot: -0.42 + k * 0.17, phase: k * 1.7 };
  }

  private pos(o: Orbit, th: number) {
    const x = o.a * Math.cos(th);
    const y = o.b * Math.sin(th);
    return {
      u: x * Math.cos(o.rot) - y * Math.sin(o.rot),
      v: x * Math.sin(o.rot) + y * Math.cos(o.rot),
      front: Math.sin(th) > 0,
    };
  }

  draw(d: DotCanvas, t: number, input: HeroInput) {
    const pal = input.palette as MeridianPalette;
    const N = d.N;
    const PR = 0.3;
    const speedMul = input.running ? 1.7 : 1;
    const dt = this.lastT === 0 ? 0 : Math.min(0.2, t - this.lastT);
    this.lastT = t;
    const sats = input.satellites.slice(0, 5);
    const orbits = sats.map((_, k) => this.orbit(k));
    sats.forEach((s, k) => {
      if (this.angles[k] === undefined) this.angles[k] = orbits[k].phase;
      this.angles[k] += dt * (0.18 + s.activity * 0.5) * speedMul;
    });
    const occluded = (u: number, v: number) => Math.hypot(u, v) < PR;

    d.begin();
    for (const st of this.stars) {
      const b = 0.5 + 0.5 * Math.sin(t * st.sp + st.ph);
      if (b > 0.35 && Math.hypot(st.u, st.v) > PR + 0.05) d.dot(d.cell(st.u), d.cell(st.v), pal.star, 0.28 + b * 0.32);
    }
    const drawOrbit = (o: Orbit, front: boolean) => {
      const steps = Math.round(o.a * N * 2.4);
      for (let k = 0; k < steps; k += 2) {
        const q = this.pos(o, (k / steps) * Math.PI * 2);
        if (q.front !== front) continue;
        if (!front && occluded(q.u, q.v)) continue;
        d.dot(d.cell(q.u), d.cell(q.v), pal.orbit, 0.45);
      }
    };
    orbits.forEach((o) => drawOrbit(o, false));

    const L = [-0.55, -0.55, 0.63];
    for (let j = 0; j < N; j++) {
      const v = d.u(j);
      for (let i = 0; i < N; i++) {
        const u = d.u(i);
        const r2 = (u * u + v * v) / (PR * PR);
        if (r2 > 1) continue;
        const z = Math.sqrt(1 - r2);
        const nx = u / PR;
        const ny = v / PR;
        const shade = Math.max(0, nx * L[0] + ny * L[1] + z * L[2]);
        const lat = Math.asin(Math.max(-1, Math.min(1, ny)));
        const lon = Math.atan2(nx, z) + t * 0.22 * speedMul;
        const band = Math.sin(lat * 9 + 0.7 * Math.sin(lon * 2.3));
        const idx = Math.max(0, Math.min(4, Math.round(shade * 3.4 + band * 0.55 + this.flash * 1.2)));
        d.dot(i, j, pal.planet[idx], 0.66);
      }
    }
    orbits.forEach((o) => drawOrbit(o, true));

    sats.forEach((s, k) => {
      const o = orbits[k];
      const th = this.angles[k];
      for (let tr = 9; tr >= 0; tr--) {
        if (tr !== 0 && tr % 2) continue;
        const q = this.pos(o, th - tr * 0.05);
        if (!q.front && occluded(q.u, q.v)) continue;
        if (tr === 0) {
          const w = Math.min(1.4, s.weight);
          d.dot(d.cell(q.u), d.cell(q.v), s.color, 0.7 + Math.min(1, w) * 0.3);
          if (w > 0.6) {
            d.dot(d.cell(q.u) + 1, d.cell(q.v), s.color, 0.6);
            d.dot(d.cell(q.u), d.cell(q.v) + 1, s.color, 0.6);
          }
        } else {
          d.dot(d.cell(q.u), d.cell(q.v), pal.orbit, 0.5 - tr * 0.035);
        }
      }
    });
    if (this.meteor) {
      const m = this.meteor;
      m.u += 0.045;
      m.v += 0.022;
      m.life -= 0.02;
      for (let k = 0; k < 14; k++) d.dot(d.cell(m.u - k * 0.025), d.cell(m.v - k * 0.0125), k < 2 ? pal.trail : pal.star, 0.75 - k * 0.04);
      if (m.life <= 0 || m.u > 1.2) this.meteor = null;
    }
    this.flash = Math.max(0, this.flash - 0.03);
    d.end();
  }
}

export function createEngine(motif: MotifKey): HeroEngine {
  if (motif === 'tide') return new TideEngine();
  if (motif === 'meridian') return new MeridianEngine();
  return new SandEngine();
}

export const HERO_PALETTES: Record<MotifKey, Record<'light' | 'dark', HeroPalette>> = {
  sandglass: {
    light: { sand: ['#d9b27a', '#c8965a', '#b37a3e', '#9b632c'], glass: 'rgba(74,52,26,0.32)', cap: '#3b2f22', faint: 'rgba(74,52,26,0.08)', spark: '#f6e2bd' },
    dark: { sand: ['#a87a46', '#c6935a', '#ddb07a', '#f0cf9e'], glass: 'rgba(241,220,190,0.30)', cap: '#e9dcc6', faint: 'rgba(241,220,190,0.07)', spark: '#fff1d6' },
  },
  tide: {
    light: { water: ['#bfe6df', '#7fcdc3', '#3fa9a2', '#13807d', '#0d5d63'], foam: '#f4fffd', rim: 'rgba(14,60,66,0.22)', mist: 'rgba(14,90,96,0.10)' },
    dark: { water: ['#174a52', '#1f6b70', '#2b9893', '#45cbbf', '#9be9de'], foam: '#e2fffb', rim: 'rgba(150,220,215,0.25)', mist: 'rgba(150,220,215,0.09)' },
  },
  meridian: {
    light: { planet: ['#c9cbe8', '#9aa0d6', '#6b71c0', '#3b3fb4', '#23266f'], orbit: 'rgba(30,34,90,0.30)', star: 'rgba(30,34,90,0.35)', trail: '#3b3fb4' },
    dark: { planet: ['#1d2148', '#33397a', '#5a62b8', '#8f99ee', '#d6dbff'], orbit: 'rgba(170,182,255,0.32)', star: 'rgba(231,233,246,0.9)', trail: '#e7e9f6' },
  },
};
