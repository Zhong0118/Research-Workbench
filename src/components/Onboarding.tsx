import { useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowRight, Check } from 'lucide-react';
import { MOTIF_LIST, MOTIFS } from '../domain/motifs';
import type { ThemeMode } from '../domain/types';
import { useSandglassStore } from '../store/useSandglassStore';
import { useAppearance } from '../hooks/useAppearance';
import { THEME_MOTION } from '../theme/motion';
import { HeroScene } from './hero/HeroScene';
import { MotifIcon } from './MotifIcon';
import { ConceptMap } from './ConceptMap';

/**
 * 首次启动引导（只出现一次）：
 * 1. 选主题与明暗——点选后整个应用立即换装，背后就是真实界面
 * 2. 选择带着示例项目上手，还是从空白开始
 */
export function Onboarding() {
  const settings = useSandglassStore((s) => s.settings);
  const updateSettings = useSandglassStore((s) => s.updateSettings);
  const completeOnboarding = useSandglassStore((s) => s.completeOnboarding);
  const appearance = useAppearance();
  const [step, setStep] = useState<0 | 1>(0);
  const copy = MOTIFS[settings.motif];
  const tm = THEME_MOTION[settings.motif];

  const finish = (startFresh: boolean) => void completeOnboarding({ startFresh });

  return (
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-label="欢迎使用流沙"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.3 }}
      className="bg-dot-grid fixed inset-0 z-[55] flex flex-col items-center justify-center overflow-y-auto px-6 py-10"
      style={{ color: 'var(--ink-primary)' }}
    >
      <div data-tauri-drag-region className="absolute inset-x-0 top-0 h-10" />

      <motion.div key={`${step}-${settings.motif}`} variants={tm.container} initial="hidden" animate="show" className="flex w-full max-w-[640px] flex-col items-center text-center">
        <motion.div
          variants={tm.item}
          style={step === 0 ? { width: 'clamp(150px, 28vh, 230px)', height: 'clamp(150px, 28vh, 230px)' } : { width: 'clamp(90px, 13vh, 130px)', height: 'clamp(90px, 13vh, 130px)' }}
        >
          <HeroScene
            motif={settings.motif}
            appearance={appearance}
            progress={step === 0 ? 0.35 : 0.7}
            running
            reducedMotion={settings.motion === 'reduce'}
            persistKey="onboarding"
            className="h-full w-full"
            label={`${copy.name}主视觉`}
          />
        </motion.div>

        {step === 0 ? (
          <>
            <motion.p variants={tm.item} className="sg-kicker mt-2 text-[13px]">
              {copy.kicker}
            </motion.p>
            <motion.h1 variants={tm.item} className="sg-display mt-3 text-[26px] tracking-[-0.01em]">
              欢迎使用{copy.name}
            </motion.h1>
            <motion.p variants={tm.item} className="mt-2 max-w-[460px] text-[13px] leading-relaxed" style={{ color: 'var(--ink-secondary)' }}>
              把几个长期项目放在一张桌上：专注计时、阶段推进、交付验收和每日复盘，全部只存在这台 Mac 上。先挑一个你看着舒服的样子。
            </motion.p>

            <motion.div variants={tm.item} className="mt-6 grid w-full grid-cols-3 gap-2.5">
              {MOTIF_LIST.map((m) => {
                const on = settings.motif === m.key;
                return (
                  <button
                    key={m.key}
                    type="button"
                    aria-pressed={on}
                    onClick={() => void updateSettings({ motif: m.key })}
                    data-motif={m.key}
                    data-theme={appearance}
                    className="flex flex-col items-start gap-1 rounded-[var(--radius-lg)] p-3 text-left transition-transform active:translate-y-[1px]"
                    style={{
                      background: 'var(--bg-surface)',
                      color: 'var(--ink-primary)',
                      border: on ? '1.5px solid var(--accent)' : '1px solid var(--hairline-strong)',
                    }}
                  >
                    <span className="flex w-full items-center justify-between">
                      <MotifIcon motif={m.key} size={16} className="text-[var(--accent)]" />
                      {on && <Check size={14} style={{ color: 'var(--accent)' }} />}
                    </span>
                    <span className="sg-display mt-1 text-[15px]">{m.name}</span>
                    <span className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                      {m.subtitle}
                    </span>
                  </button>
                );
              })}
            </motion.div>

            <motion.div variants={tm.item} className="mt-4 flex items-center gap-1 rounded-[var(--radius-md)] p-0.5 text-xs" style={{ background: 'var(--badge-bg)', border: '1px solid var(--hairline)' }}>
              {(
                [
                  { key: 'light', label: '浅色' },
                  { key: 'dark', label: '深色' },
                  { key: 'system', label: '跟随系统' },
                ] as Array<{ key: ThemeMode; label: string }>
              ).map((opt) => {
                const on = settings.themeMode === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    aria-pressed={on}
                    onClick={() => void updateSettings({ themeMode: opt.key })}
                    className="rounded-[var(--radius-sm)] px-3 py-1 font-medium"
                    style={{
                      background: on ? 'var(--bg-surface)' : 'transparent',
                      color: on ? 'var(--ink-primary)' : 'var(--ink-muted)',
                      boxShadow: on ? 'var(--shadow-card)' : 'none',
                    }}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </motion.div>

            <motion.button
              variants={tm.item}
              type="button"
              onClick={() => setStep(1)}
              className="px-btn-primary mt-7 flex h-10 items-center gap-1.5 rounded-[var(--radius-btn)] px-5 text-[13px] font-semibold"
              style={{ background: 'var(--accent)' }}
            >
              就用{copy.name}
              <ArrowRight size={14} />
            </motion.button>
            <motion.p variants={tm.item} className="mt-2 text-[11px]" style={{ color: 'var(--ink-muted)' }}>
              之后随时可以在设置里更换
            </motion.p>
          </>
        ) : (
          <>
            <motion.h1 variants={tm.item} className="sg-display mt-4 text-[24px] tracking-[-0.01em]">
              从哪里开始？
            </motion.h1>
            <motion.p variants={tm.item} className="mt-2 max-w-[460px] text-[13px] leading-relaxed" style={{ color: 'var(--ink-secondary)' }}>
              示例里有几条论文、开发与交付项目，适合先摸一遍各个页面；熟悉之后可以在「设置 → 危险区」一键清空。
            </motion.p>

            <motion.div variants={tm.item} className="mt-6 grid w-full grid-cols-1 gap-2.5 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => finish(false)}
                className="flex flex-col items-start gap-1 rounded-[var(--radius-lg)] p-4 text-left transition-colors"
                style={{ background: 'var(--bg-surface)', border: '1.5px solid var(--accent)' }}
              >
                <span className="text-[14px] font-semibold">先看看示例项目</span>
                <span className="text-[11.5px]" style={{ color: 'var(--ink-muted)' }}>
                  带着 4 个示例项目、任务与两周专注记录进入
                </span>
              </button>
              <button
                type="button"
                onClick={() => finish(true)}
                className="flex flex-col items-start gap-1 rounded-[var(--radius-lg)] p-4 text-left transition-colors hover:border-[var(--hairline-strong)]"
                style={{ background: 'var(--bg-surface)', border: '1px solid var(--hairline)' }}
              >
                <span className="text-[14px] font-semibold">从空白开始</span>
                <span className="text-[11.5px]" style={{ color: 'var(--ink-muted)' }}>
                  不要示例，直接建立自己的第一个项目
                </span>
              </button>
            </motion.div>

            <motion.div variants={tm.item} className="sg-l1 mt-5 w-full p-4">
              <div className="sg-label mb-2.5">先认识几样东西</div>
              <ConceptMap compact />
            </motion.div>

            <motion.ul variants={tm.item} className="mt-5 flex flex-wrap justify-center gap-x-5 gap-y-1.5 text-[11.5px]" style={{ color: 'var(--ink-muted)' }}>
              <li>首页向下滚动 / ↓ 展开推进视图</li>
              <li>⌘K 搜索项目、任务、笔记</li>
              <li>点菜单栏图标随时开始专注</li>
            </motion.ul>

            <motion.button variants={tm.item} type="button" onClick={() => setStep(0)} className="sg-link mt-4">
              ← 换个主题
            </motion.button>
          </>
        )}
      </motion.div>
    </motion.div>
  );
}
