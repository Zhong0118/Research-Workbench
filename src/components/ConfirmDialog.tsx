import { useEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle } from 'lucide-react';
import { useSandglassStore } from '../store/useSandglassStore';

/**
 * 全局二次确认。由 store.requestConfirm() 驱动，叠在任务弹窗等其他浮层之上；
 * Esc 只关闭自己（捕获阶段拦截，不会连带关闭下层弹窗），Enter 确认。
 */
export function ConfirmDialog() {
  const confirm = useSandglassStore((s) => s.confirmDialog);
  const resolveConfirm = useSandglassStore((s) => s.resolveConfirm);
  const cancelRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!confirm) return;
    cancelRef.current?.focus();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        resolveConfirm(false);
      } else if (e.key === 'Enter' && !e.isComposing) {
        e.preventDefault();
        e.stopImmediatePropagation();
        resolveConfirm(true);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [confirm, resolveConfirm]);

  return (
    <AnimatePresence>
      {confirm && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.12 }}
          onClick={() => resolveConfirm(false)}
          className="fixed inset-0 z-[60] flex items-center justify-center p-4 backdrop-blur-[2px]"
          style={{ background: 'color-mix(in srgb, var(--bg-chamber) 40%, transparent)' }}
        >
          <motion.div
            role="alertdialog"
            aria-modal="true"
            aria-label={confirm.title}
            initial={{ opacity: 0, scale: 0.97, y: 6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.98, y: 4 }}
            transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[420px] rounded-[var(--radius-xl)] p-5"
            style={{
              background: 'var(--bg-surface)',
              border: '1px solid var(--hairline-strong)',
              boxShadow: 'var(--shadow-float)',
            }}
          >
            <div className="flex items-start gap-3">
              {confirm.danger && (
                <span
                  className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-[var(--radius-md)]"
                  style={{ background: 'var(--danger-soft)', color: 'var(--danger)' }}
                >
                  <AlertTriangle size={15} />
                </span>
              )}
              <div className="min-w-0">
                <h2 className="text-[15px] font-semibold leading-snug" style={{ color: 'var(--ink-primary)' }}>
                  {confirm.title}
                </h2>
                {confirm.message && (
                  <p className="mt-1.5 text-[13px] leading-relaxed" style={{ color: 'var(--ink-secondary)' }}>
                    {confirm.message}
                  </p>
                )}
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                ref={cancelRef}
                type="button"
                onClick={() => resolveConfirm(false)}
                className="px-btn h-8 rounded-[var(--radius-md)] px-3.5 text-xs font-medium"
                style={{ background: 'var(--bg-surface)', color: 'var(--ink-primary)' }}
              >
                取消
              </button>
              <button
                type="button"
                onClick={() => resolveConfirm(true)}
                className="px-btn-primary h-8 rounded-[var(--radius-md)] px-3.5 text-xs font-semibold text-[var(--on-accent)]"
                style={{ background: confirm.danger ? 'var(--danger)' : 'var(--accent)' }}
              >
                {confirm.confirmLabel ?? '确认'}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
