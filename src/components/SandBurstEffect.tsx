import { AnimatePresence, motion } from 'framer-motion';

const PARTICLES = [
  { dx: -34, dy: -22, size: 5, color: '#2563EB' },
  { dx: -20, dy: -32, size: 4, color: '#60A5FA' },
  { dx: -6, dy: -36, size: 5, color: '#0F172A' },
  { dx: 10, dy: -34, size: 4, color: '#3B82F6' },
  { dx: 24, dy: -26, size: 5, color: '#2563EB' },
  { dx: 36, dy: -16, size: 4, color: '#93C5FD' },
  { dx: -28, dy: 8, size: 4, color: '#60A5FA' },
  { dx: 28, dy: 10, size: 4, color: '#3B82F6' },
  { dx: -12, dy: 16, size: 3, color: '#2563EB' },
  { dx: 14, dy: 18, size: 3, color: '#93C5FD' },
];

/**
 * Crisp square pixel-grain scatter when a task is completed.
 */
export function SandBurstEffect({ triggerKey }: { triggerKey: number }) {
  if (triggerKey <= 0) return null;
  return (
    <div className="pointer-events-none fixed inset-0 z-50 overflow-hidden" aria-hidden="true">
      <AnimatePresence>
        <motion.div
          key={triggerKey}
          initial={{ opacity: 1 }}
          animate={{ opacity: 0 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.65, ease: 'easeOut' }}
          className="absolute left-1/2 top-24"
        >
          {PARTICLES.map((p, idx) => (
            <motion.span
              key={idx}
              initial={{ x: 0, y: 0, opacity: 1 }}
              animate={{
                x: p.dx,
                y: p.dy + 26,
                opacity: 0,
              }}
              transition={{ duration: 0.52, ease: [0.22, 1, 0.36, 1] }}
              className="absolute rounded-[1px]"
              style={{
                width: p.size,
                height: p.size,
                background: p.color,
              }}
            />
          ))}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
