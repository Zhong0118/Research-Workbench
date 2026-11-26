import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowDown,
  ArrowUp,
  BarChart3,
  Calendar,
  FileText,
  FolderKanban,
  Maximize2,
  Moon,
  Play,
  Plus,
  Search,
  Settings,
  Sun,
} from 'lucide-react';
import { MOTIF_LIST } from '../domain/motifs';
import type { NavView } from '../domain/types';
import { useSandglassStore } from '../store/useSandglassStore';
import { useAppearance } from '../hooks/useAppearance';
import { MotifIcon } from './MotifIcon';

interface PaletteAction {
  id: string;
  group: string;
  label: string;
  hint?: string;
  /** 额外参与搜索的文本（如笔记正文），不显示 */
  search?: string;
  icon: React.ReactNode;
  run: () => void;
}

export function CommandPalette() {
  const {
    cmdkOpen,
    setCmdkOpen,
    projects,
    tasks,
    notes,
    settings,
    setView,
    openProject,
    openNote,
    setHyperfocusOpen,
    setHomeMode,
    openTaskDialog,
    updateSettings,
    startFocus,
  } = useSandglassStore();
  const appearance = useAppearance();

  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdkOpen(!cmdkOpen);
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        setCmdkOpen(false);
        openTaskDialog();
      } else if (e.key === 'Escape' && cmdkOpen) {
        setCmdkOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [cmdkOpen, openTaskDialog, setCmdkOpen]);

  useEffect(() => {
    if (cmdkOpen) {
      setQuery('');
      setActive(0);
      setTimeout(() => inputRef.current?.focus(), 40);
    }
  }, [cmdkOpen]);

  const actions = useMemo<PaletteAction[]>(() => {
    const close = () => setCmdkOpen(false);
    const go = (view: NavView) => () => {
      setView(view);
      close();
    };
    const projectTitle = new Map(projects.map((p) => [p.id, p.title]));
    const list: PaletteAction[] = [
      {
        id: 'act-new-task',
        group: '操作',
        label: '新建任务',
        hint: '⌘N',
        icon: <Plus size={15} />,
        run: () => {
          close();
          openTaskDialog();
        },
      },
      {
        id: 'act-hf',
        group: '操作',
        label: '进入全屏专注',
        icon: <Maximize2 size={15} />,
        run: () => {
          setHyperfocusOpen(true);
          close();
        },
      },
      {
        id: 'act-calm',
        group: '操作',
        label: settings.homeMode === 'calm' ? '首页：展开推进视图' : '首页：回到意境态',
        icon: settings.homeMode === 'calm' ? <ArrowDown size={15} /> : <ArrowUp size={15} />,
        run: () => {
          setHomeMode(settings.homeMode === 'calm' ? 'detail' : 'calm');
          setView('today');
          close();
        },
      },
      {
        id: 'act-theme',
        group: '操作',
        label: appearance === 'dark' ? '切换到浅色' : '切换到深色',
        icon: appearance === 'dark' ? <Sun size={15} /> : <Moon size={15} />,
        run: () => {
          void updateSettings({ themeMode: appearance === 'dark' ? 'light' : 'dark' });
          close();
        },
      },
      ...MOTIF_LIST.filter((m) => m.key !== settings.motif).map((m) => ({
        id: `motif-${m.key}`,
        group: '主题',
        label: `切换到${m.name} · ${m.english}`,
        hint: m.subtitle,
        icon: <MotifIcon motif={m.key} size={15} />,
        run: () => {
          void updateSettings({ motif: m.key });
          close();
        },
      })),
      { id: 'nav-today', group: '页面', label: '总览与推进', icon: <MotifIcon motif={settings.motif} size={15} />, run: go('today') },
      { id: 'nav-projects', group: '页面', label: '项目工作台', icon: <FolderKanban size={15} />, run: go('projects') },
      { id: 'nav-calendar', group: '页面', label: '甘特时间轴', icon: <Calendar size={15} />, run: go('calendar') },
      { id: 'nav-telemetry', group: '页面', label: '复盘与档案', icon: <BarChart3 size={15} />, run: go('telemetry') },
      { id: 'nav-notes', group: '页面', label: '笔记', icon: <FileText size={15} />, run: go('notes') },
      { id: 'nav-settings', group: '页面', label: '设置', icon: <Settings size={15} />, run: go('settings') },
    ];

    for (const p of projects) {
      list.push({
        id: `p-${p.id}`,
        group: '项目',
        label: p.title,
        hint: p.stakeholder || `#${p.tag}`,
        icon: <span className="block h-2 w-2 rounded-[var(--radius-dot)]" style={{ background: p.color }} />,
        run: () => {
          openProject(p.id);
          close();
        },
      });
    }

    for (const t of tasks.filter((x) => !x.done)) {
      list.push({
        id: `t-${t.id}`,
        group: '专注',
        label: t.title,
        hint: t.projectId ? projectTitle.get(t.projectId) : undefined,
        icon: <Play size={15} />,
        run: () => {
          void startFocus(t.id);
          setView('today');
          close();
        },
      });
    }

    for (const n of notes) {
      list.push({
        id: `n-${n.id}`,
        group: '笔记',
        label: n.title || '未命名笔记',
        search: n.content.slice(0, 2000),
        icon: <FileText size={15} />,
        run: () => {
          openNote(n.id);
          close();
        },
      });
    }

    return list;
  }, [
    appearance,
    notes,
    openNote,
    openProject,
    openTaskDialog,
    projects,
    setCmdkOpen,
    setHomeMode,
    setHyperfocusOpen,
    setView,
    settings.homeMode,
    settings.motif,
    startFocus,
    tasks,
    updateSettings,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      // 空查询：常用操作 + 最近未完成任务
      return [...actions.filter((a) => a.group === '操作'), ...actions.filter((a) => a.group === '专注').slice(0, 5)];
    }
    const hit = (a: PaletteAction) =>
      a.label.toLowerCase().includes(q) ||
      a.group.toLowerCase().includes(q) ||
      (a.hint?.toLowerCase().includes(q) ?? false) ||
      (a.search?.toLowerCase().includes(q) ?? false);
    // 标题命中排在正文命中之前
    const byTitle = actions.filter((a) => a.label.toLowerCase().includes(q));
    const rest = actions.filter((a) => !a.label.toLowerCase().includes(q) && hit(a));
    return [...byTitle, ...rest].slice(0, 30);
  }, [actions, query]);

  const activeIndex = Math.min(active, Math.max(0, filtered.length - 1));

  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(`[data-index="${activeIndex}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex]);

  return (
    <AnimatePresence>
      {cmdkOpen && (
        <motion.div
          key="cmdk-overlay"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          onClick={() => setCmdkOpen(false)}
          className="fixed inset-0 z-50 flex items-start justify-center pt-24 backdrop-blur-[3px]"
          style={{ background: 'color-mix(in srgb, var(--bg-chamber) 30%, transparent)' }}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="搜索或命令"
            initial={{ opacity: 0, scale: 0.97, y: -8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.98, y: -6 }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg overflow-hidden rounded-[var(--radius-xl)]"
            style={{
              background: 'var(--bg-surface)',
              border: '1px solid var(--hairline-strong)',
              boxShadow: 'var(--shadow-float)',
            }}
          >
            <div className="flex items-center gap-3 px-4 py-3.5" style={{ borderBottom: '1px solid var(--hairline)' }}>
              <Search size={17} style={{ color: 'var(--ink-muted)' }} />
              <input
                ref={inputRef}
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setActive(0);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    setActive((i) => (filtered.length ? (Math.min(i, filtered.length - 1) + 1) % filtered.length : 0));
                  } else if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    setActive((i) => (filtered.length ? (Math.min(i, filtered.length - 1) - 1 + filtered.length) % filtered.length : 0));
                  } else if (e.key === 'Enter') {
                    e.preventDefault();
                    filtered[activeIndex]?.run();
                  }
                }}
                role="combobox"
                aria-expanded="true"
                aria-controls="cmdk-list"
                aria-activedescendant={filtered[activeIndex] ? `cmdk-${filtered[activeIndex].id}` : undefined}
                placeholder="搜索项目、任务、笔记或命令…"
                className="flex-1 bg-transparent text-sm outline-none"
                style={{ color: 'var(--ink-primary)' }}
              />
              <span className="font-mono-num rounded-[var(--radius-sm)] px-1.5 py-0.5 text-[11px]" style={{ border: '1px solid var(--hairline-strong)', color: 'var(--ink-muted)' }}>
                ESC
              </span>
            </div>

            <div ref={listRef} id="cmdk-list" role="listbox" className="max-h-80 overflow-y-auto p-1.5">
              {filtered.length === 0 ? (
                <div className="py-10 text-center text-sm" style={{ color: 'var(--ink-muted)' }}>
                  没有匹配的项目、任务、笔记或命令
                </div>
              ) : (
                filtered.map((item, idx) => {
                  const on = idx === activeIndex;
                  return (
                    <button
                      key={item.id}
                      id={`cmdk-${item.id}`}
                      data-index={idx}
                      role="option"
                      aria-selected={on}
                      onClick={item.run}
                      onMouseMove={() => active !== idx && setActive(idx)}
                      className="flex w-full items-center gap-3 rounded-[var(--radius-md)] px-3 py-2 text-left text-[13px]"
                      style={{ background: on ? 'var(--accent-soft)' : undefined }}
                    >
                      <span className="flex w-4 justify-center" style={{ color: on ? 'var(--accent-ink)' : 'var(--ink-muted)' }}>
                        {item.icon}
                      </span>
                      <span className="min-w-0 flex-1 truncate" style={{ color: 'var(--ink-primary)' }}>
                        {item.label}
                        {item.hint && (
                          <span className="ml-2 text-[11.5px]" style={{ color: 'var(--ink-muted)' }}>
                            {item.hint}
                          </span>
                        )}
                      </span>
                      <span className="sg-label shrink-0">{item.group}</span>
                    </button>
                  );
                })
              )}
            </div>
            <div className="flex gap-3 px-4 py-2 text-[11px]" style={{ borderTop: '1px solid var(--hairline)', color: 'var(--ink-muted)' }}>
              <span>↑↓ 选择</span>
              <span>↵ 执行</span>
              <span>⌘N 新建任务</span>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
