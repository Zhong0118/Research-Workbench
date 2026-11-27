import { useEffect, useState } from 'react';
import { todayIso } from '../utils/date';

/**
 * 当前日期（YYYY-MM-DD），跨过午夜自动更新。
 * Mac 睡眠时定时器可能被推迟，所以唤醒 / 窗口重新可见时也重新核对一次。
 */
export function useToday(): string {
  const [today, setToday] = useState(() => todayIso());

  useEffect(() => {
    let timer: number | undefined;
    const check = () => setToday((prev) => (prev === todayIso() ? prev : todayIso()));
    const schedule = () => {
      const now = new Date();
      const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 1);
      timer = window.setTimeout(() => {
        check();
        schedule();
      }, next.getTime() - now.getTime());
    };
    schedule();
    const onVisible = () => {
      if (document.visibilityState === 'visible') check();
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', check);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', check);
    };
  }, []);

  return today;
}
