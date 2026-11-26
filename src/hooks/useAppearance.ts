import { useEffect, useState } from 'react';
import { useSandglassStore } from '../store/useSandglassStore';

function systemDark(): boolean {
  return typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-color-scheme: dark)').matches;
}

/** 当前实际生效的明暗（跟随系统时会随系统切换实时更新） */
export function useAppearance(): 'light' | 'dark' {
  const mode = useSandglassStore((s) => s.settings.themeMode);
  const [sys, setSys] = useState(systemDark);
  useEffect(() => {
    if (mode !== 'system' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const on = () => setSys(mq.matches);
    on();
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, [mode]);
  if (mode === 'light' || mode === 'dark') return mode;
  return sys ? 'dark' : 'light';
}
