import { AnimatePresence, motion } from 'framer-motion';
import type { MotifKey } from '../domain/types';

/** 流沙：一撮沙粒向上散开后受重力落下 */
const GRAINS = Array.from({ length: 14 }, (_, i) => {
  const a = (-Math.PI / 2) + ((i / 13) - 0.5) * 2.2;
  const v = 26 + ((i * 37) % 17);
  return { dx: Math.cos(a) * v, dy: Math.sin(a) * v, size: 3 + (i % 3), tone: i % 3 };
});

/**
 * 完成任务的主题化反馈（非首页时显示；首页由主视觉自己播放）。
 * - 流沙：方形沙粒散落
 * - 潮汐：两圈涟漪扩散
 * - 星轨：一道斜向流星划过
 */
export function SandBurstEffect({ triggerKey, motif }: { triggerKey: number; motif: MotifKey }) {
  if (triggerKey <= 0) return null;
  return (
    <div className="pointer-events-none fixed inset-0 z-50 overflow-hidden" aria-hidden="true">
      <AnimatePresence>
        <motion.div
          key={triggerKey}
          initial={{ opacity: 1 }}
          animate={{ opacity: 0 }}
          transition={{ duration: 0.9, ease: 'easeIn' }}
          className="absolute left-1/2 top-24"
        >
          {motif === 'sandglass' &&
            GRAINS.map((p, idx) => (
              <motion.span
                key={idx}
                initial={{ x: 0, y: 0 }}
                animate={{ x: [0, p.dx, p.dx * 1.15], y: [0, p.dy, p.dy + 46] }}
                transition={{ duration: 0.8, times: [0, 0.42, 1], ease: ['easeOut', 'easeIn'] }}
                className="absolute"
                style={{
                  width: p.size,
                  height: p.size,
                  background: p.tone === 0 ? 'var(--accent)' : p.tone === 1 ? 'var(--accent-hover)' : 'var(--ink-secondary)',
                }}
              />
            ))}

          {motif === 'tide' &&
            [0, 0.16].map((delay) => (
              <motion.span
                key={delay}
                initial={{ scale: 0.1, opacity: 0.9 }}
                animate={{ scale: 1, opacity: 0 }}
                transition={{ duration: 0.85, delay, ease: [0.45, 0.05, 0.25, 1] }}
                className="absolute -left-10 -top-4 h-8 w-20 rounded-[50%]"
                style={{ border: '2px dotted var(--accent)' }}
              />
            ))}

          {motif === 'meridian' && (
            <motion.span
              initial={{ x: -90, y: -40, opacity: 0 }}
              animate={{ x: 70, y: 22, opacity: [0, 1, 0] }}
              transition={{ duration: 0.7, ease: [0.65, 0, 0.35, 1] }}
              className="absolute h-[2px] w-16 origin-right rotate-[18deg] rounded-full"
              style={{ background: 'linear-gradient(90deg, transparent, var(--accent))' }}
            />
          )}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
