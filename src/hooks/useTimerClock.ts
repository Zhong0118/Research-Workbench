import { useEffect, useState } from 'react';
import { useSandglassStore } from '../store/useSandglassStore';
import { timerDisplaySeconds, timerElapsedMs, timerElapsedSeconds, timerIsActive } from '../platform/timerService';

/**
 * 只在需要显示计时的组件里按墙钟刷新，store 本身不再每秒变化，
 * 因此计时进行中不会触发整棵应用树的重渲染。
 */
export function useTimerClock() {
  const timer = useSandglassStore((s) => s.timer);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    setNow(Date.now());
    if (!timer.running) return;
    // 对齐到「已用时长」的下一个整秒刷新：每秒只渲染一次，且不会跳秒
    let id = 0;
    const schedule = () => {
      const wait = 1000 - (timerElapsedMs(timer) % 1000) + 8;
      id = window.setTimeout(() => {
        setNow(Date.now());
        schedule();
      }, wait);
    };
    schedule();
    return () => window.clearTimeout(id);
  }, [timer]);

  const elapsedSeconds = timerElapsedSeconds(timer, now);
  return {
    timer,
    elapsedSeconds,
    displaySeconds: timerDisplaySeconds(timer, now),
    active: timerIsActive(timer, now),
    /** 0..1，倒计时为已用比例，正计时按 60 分钟一圈 */
    progress:
      timer.mode === 'stopwatch'
        ? Math.min(1, elapsedSeconds / 3600)
        : Math.min(1, elapsedSeconds / Math.max(1, timer.targetSeconds)),
  };
}
