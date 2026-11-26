import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Search,
  Play,
  Sun,
  Moon,
  Sparkles,
  FolderKanban,
  FileText,
  CheckCircle2,
  BarChart3,
  Calendar,
  Settings,
  Plus,
} from 'lucide-react';
import { MOTIF_LIST } from '../domain/motifs';
import { useSandglassStore } from '../store/useSandglassStore';

interface PaletteAction {
  id: string;
  group: string;
  label: string;
  hint?: string;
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
    setSelectedProjectId,
    setHyperfocusOpen,
    openTaskDialog,
    updateSettings,
    startFocus,
  } = useSandglassStore();

  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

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
      setTimeout(() => inputRef.current?.focus(), 40);
    }
  }, [cmdkOpen]);

  const actions = useMemo<PaletteAction[]>(() => {
    const list: PaletteAction[] = [
      {
        id: 'act-new-task',
        group: '快捷操作',
        label: '新建任务',
        hint: '⌘N',
        icon: <Plus size={15} />,
        run: () => {
          setCmdkOpen(false);
          openTaskDialog();
        },
      },
      {
        id: 'act-hf',
        group: '快捷操作',
        label: '进入全屏专注模式',
        hint: 'Focus',
        icon: <Play size={15} />,
        run: () => {
          setHyperfocusOpen(true);
          setCmdkOpen(false);
        },
      },
      {
        id: 'act-theme',
        group: '快捷操作',
        label: settings.themeMode === 'dark' ? '切换到浅色模式' : '切换到深色模式',
        icon: settings.themeMode === 'dark' ? <Sun size={15} /> : <Moon size={15} />,
        run: () => {
          void updateSettings({ themeMode: settings.themeMode === 'dark' ? 'light' : 'dark' });
          setCmdkOpen(false);
        },
      },
      ...MOTIF_LIST.map((m) => ({
        id: `motif-${m.key}`,
        group: '视觉主题',
        label: `切换主题：${m.name} · ${m.english}`,
        hint: m.subtitle,
        icon: <Sparkles size={15} />,
        run: () => {
          void updateSettings({ motif: m.key });
          setCmdkOpen(false);
        },
      })),
      {
        id: 'nav-today',
        group: '页面',
        label: '前往今天',
        icon: <CheckCircle2 size={15} />,
        run: () => {
          setView('today');
          setCmdkOpen(false);
        },
      },
      {
        id: 'nav-telemetry',
        group: '页面',
        label: '前往统计与复盘',
        icon: <BarChart3 size={15} />,
        run: () => {
          setView('telemetry');
          setCmdkOpen(false);
        },
      },
      {
        id: 'nav-projects',
        group: '页面',
        label: '前往项目',
        icon: <FolderKanban size={15} />,
        run: () => {
          setView('projects');
          setCmdkOpen(false);
        },
      },
      {
        id: 'nav-calendar',
        group: '页面',
        label: '前往日程',
        icon: <Calendar size={15} />,
        run: () => {
          setView('calendar');
          setCmdkOpen(false);
        },
      },
      {
        id: 'nav-settings',
        group: '页面',
        label: '打开设置',
        icon: <Settings size={15} />,
        run: () => {
          setView('settings');
          setCmdkOpen(false);
        },
      },
    ];

    for (const p of projects) {
      list.push({
        id: `p-${p.id}`,
        group: '项目',
        label: p.title,
        hint: `#${p.tag}`,
        icon: <FolderKanban size={15} />,
        run: () => {
          setSelectedProjectId(p.id);
          setView('projects');
          setCmdkOpen(false);
        },
      });
    }

    for (const t of tasks.filter((x) => !x.done).slice(0, 12)) {
      list.push({
        id: `t-${t.id}`,
        group: '开始专注',
        label: t.title,
        hint: '番茄钟',
        icon: <Play size={15} />,
        run: () => {
          startFocus(t.id, 'pomodoro');
          setView('today');
          setCmdkOpen(false);
        },
      });
    }

    for (const n of notes.slice(0, 8)) {
      list.push({
        id: `n-${n.id}`,
        group: '笔记',
        label: n.title,
        icon: <FileText size={15} />,
        run: () => {
          setView('notes');
          setCmdkOpen(false);
        },
      });
    }

    return list;
  }, [
    notes,
    openTaskDialog,
    projects,
    setCmdkOpen,
    setHyperfocusOpen,
    setSelectedProjectId,
    setView,
    settings.themeMode,
    startFocus,
    tasks,
    updateSettings,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return actions.slice(0, 10);
    return actions
      .filter(
        (a) =>
          a.label.toLowerCase().includes(q) ||
          a.group.toLowerCase().includes(q) ||
          (a.hint?.toLowerCase().includes(q) ?? false),
      )
      .slice(0, 12);
  }, [actions, query]);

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
          className="fixed inset-0 z-50 flex items-start justify-center bg-slate-950/32 pt-24 backdrop-blur-[4px]"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: -10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: -6 }}
            transition={{ type: 'spring', stiffness: 440, damping: 32 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg overflow-hidden rounded-[var(--radius-xl)]"
            style={{
              background: 'var(--bg-surface)',
              border: '1px solid var(--hairline-strong)',
              boxShadow: 'var(--shadow-float)',
            }}
          >
            <div
              className="flex items-center gap-3 px-4 py-3.5"
              style={{ borderBottom: '1px solid var(--hairline)' }}
            >
              <Search size={17} style={{ color: 'var(--ink-muted)' }} />
              <input
                ref={inputRef}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && filtered[0]) {
                    filtered[0].run();
                  }
                }}
                placeholder="搜索项目、任务、笔记或命令…"
                className="flex-1 bg-transparent text-sm outline-none"
                style={{ color: 'var(--ink-primary)' }}
              />
              <span
                className="rounded-[var(--radius-md)] px-1.5 py-0.5 text-[11px] font-medium"
                style={{ background: 'var(--bg-window)', color: 'var(--ink-muted)' }}
              >
                ESC
              </span>
            </div>

            <div className="max-h-80 overflow-y-auto p-2">
              {filtered.length === 0 ? (
                <div className="py-10 text-center text-sm" style={{ color: 'var(--ink-muted)' }}>
                  没有匹配的记录或命令
                </div>
              ) : (
                filtered.map((item) => (
                  <button
                    key={item.id}
                    onClick={item.run}
                    className="flex w-full items-center gap-3 rounded-[var(--radius-xl)] px-3 py-2.5 text-left text-sm transition-colors hover:bg-[var(--bg-hover)]"
                  >
                    <span style={{ color: 'var(--accent-ink)' }}>{item.icon}</span>
                    <span className="flex-1 truncate font-medium" style={{ color: 'var(--ink-primary)' }}>
                      {item.label}
                    </span>
                    {item.hint && (
                      <span className="text-xs" style={{ color: 'var(--ink-muted)' }}>
                        {item.hint}
                      </span>
                    )}
                    <span
                      className="rounded-[var(--radius-md)] px-2 py-0.5 text-[11px]"
                      style={{ background: 'var(--badge-bg)', color: 'var(--ink-muted)' }}
                    >
                      {item.group}
                    </span>
                  </button>
                ))
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
