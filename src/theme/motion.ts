import type { Transition, Variants } from 'framer-motion';
import type { MotifKey } from '../domain/types';

/**
 * 主题动效语汇：
 * - 流沙：模块从上方落下、轻微下沉后停稳（沉降）
 * - 潮汐：模块带轻微模糊从下方浮起，节奏最慢最柔（托起）
 * - 星轨：模块沿弧线「入轨」，起止精确、无回弹
 */
export interface ThemeMotion {
  /** 共享元素形变 */
  layout: Transition;
  /** 容器：控制子模块依次入场 */
  container: Variants;
  /** 子模块入场 */
  item: Variants;
  /** 完成反馈粒子的形态 */
  burst: 'grains' | 'ripple' | 'meteor';
}

const sand: ThemeMotion = {
  layout: { duration: 0.56, ease: [0.2, 0.9, 0.25, 1] },
  container: { hidden: {}, show: { transition: { staggerChildren: 0.045, delayChildren: 0.14 } } },
  item: {
    hidden: { opacity: 0, y: -14 },
    show: { opacity: 1, y: [-14, 2, 0], transition: { duration: 0.5, times: [0, 0.72, 1], ease: [0.2, 0.9, 0.25, 1] } },
  },
  burst: 'grains',
};

const tide: ThemeMotion = {
  layout: { duration: 0.72, ease: [0.45, 0.05, 0.25, 1] },
  container: { hidden: {}, show: { transition: { staggerChildren: 0.055, delayChildren: 0.16 } } },
  item: {
    hidden: { opacity: 0, y: 18, filter: 'blur(4px)' },
    show: { opacity: 1, y: 0, filter: 'blur(0px)', transition: { duration: 0.66, ease: [0.45, 0.05, 0.25, 1] } },
  },
  burst: 'ripple',
};

const meridian: ThemeMotion = {
  layout: { duration: 0.62, ease: [0.65, 0, 0.35, 1] },
  container: { hidden: {}, show: { transition: { staggerChildren: 0.04, delayChildren: 0.12 } } },
  item: {
    hidden: { opacity: 0, x: -26, y: -10, rotate: -2.4 },
    show: {
      opacity: 1,
      x: [-26, -5, 0],
      y: [-10, -1, 0],
      rotate: [-2.4, -0.4, 0],
      transition: { duration: 0.56, times: [0, 0.62, 1], ease: [0.65, 0, 0.35, 1] },
    },
  },
  burst: 'meteor',
};

export const THEME_MOTION: Record<MotifKey, ThemeMotion> = { sandglass: sand, tide, meridian };

/** 点阵数字的点形：流沙方点，潮汐 / 星轨圆点 */
export const CLOCK_ROUND: Record<MotifKey, number> = { sandglass: 0.08, tide: 0.5, meridian: 0.5 };
