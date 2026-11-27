import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkBreaks from 'remark-breaks';
import rehypeSanitize from 'rehype-sanitize';
import { Plus, Trash2, ExternalLink, BookOpen, FlaskConical, FileText, Users, ChevronDown } from 'lucide-react';
import {
  NOTE_TEMPLATE_LABEL,
  READING_STATUS_LABEL,
  type NoteItem,
  type NoteTemplate,
  type ReadingStatus,
} from '../domain/types';
import { desktopBridge } from '../platform/desktop';
import { useSandglassStore } from '../store/useSandglassStore';
import { formatTimeHHMM, isoDateOfTs } from '../utils/date';

const TEMPLATES: Array<{ key: NoteTemplate; icon: React.ReactNode }> = [
  { key: 'quick', icon: <FileText size={13} /> },
  { key: 'experiment', icon: <FlaskConical size={13} /> },
  { key: 'meeting', icon: <Users size={13} /> },
  { key: 'literature', icon: <BookOpen size={13} /> },
];

type NoteSort = 'updated' | 'created' | 'project' | 'type';
const NOTE_SORT_LABEL: Record<NoteSort, string> = {
  updated: '最近编辑',
  created: '创建时间',
  project: '按项目',
  type: '按类型',
};
const NOTE_SORT_KEY = 'sandglass.notes.sort';

export function NotesView() {
  const { notes, projects, addNote, updateNote, deleteNote } = useSandglassStore();
  const [filter, setFilter] = useState<'all' | NoteTemplate>('all');
  const [selectedId, setSelectedId] = useState<string | null>(notes[0]?.id ?? null);
  const [editorMode, setEditorMode] = useState<'split' | 'edit' | 'preview'>('split');
  const [createMenuOpen, setCreateMenuOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [sortBy, setSortBy] = useState<NoteSort>(() => {
    const saved = typeof window !== 'undefined' ? window.localStorage.getItem(NOTE_SORT_KEY) : null;
    return saved && saved in NOTE_SORT_LABEL ? (saved as NoteSort) : 'updated';
  });
  const changeSort = (next: NoteSort) => {
    setSortBy(next);
    try {
      window.localStorage.setItem(NOTE_SORT_KEY, next);
    } catch {
      // 偏好写不进去不影响使用
    }
  };
  const pendingNoteId = useSandglassStore((st) => st.pendingNoteId);
  const consumePendingNote = useSandglassStore((st) => st.consumePendingNote);
  useEffect(() => {
    if (!pendingNoteId) return;
    setSelectedId(pendingNoteId);
    setFilter('all');
    setQuery('');
    consumePendingNote();
  }, [consumePendingNote, pendingNoteId]);

  const projectById = useMemo(() => new Map(projects.map((p, i) => [p.id, { ...p, order: i }])), [projects]);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = notes
      .filter((n) => filter === 'all' || n.template === filter)
      .filter((n) => !q || n.title.toLowerCase().includes(q) || n.content.toLowerCase().includes(q));
    const byTime = (a: NoteItem, b: NoteItem) =>
      sortBy === 'created' ? b.createdAt - a.createdAt : b.updatedAt - a.updatedAt;
    const projectRank = (n: NoteItem) => (n.projectId && projectById.has(n.projectId) ? projectById.get(n.projectId)!.order : Number.MAX_SAFE_INTEGER);
    const typeRank = (n: NoteItem) => TEMPLATES.findIndex((t) => t.key === n.template);
    return list.sort((a, b) => {
      if (sortBy === 'project') return projectRank(a) - projectRank(b) || byTime(a, b);
      if (sortBy === 'type') return typeRank(a) - typeRank(b) || byTime(a, b);
      return byTime(a, b);
    });
  }, [filter, notes, projectById, query, sortBy]);
  /** 按项目 / 类型排序时，在每组第一条前插入组标题 */
  const groupOf = (n: NoteItem): string | null => {
    if (sortBy === 'project') return n.projectId && projectById.has(n.projectId) ? projectById.get(n.projectId)!.title : '未关联项目';
    if (sortBy === 'type') return NOTE_TEMPLATE_LABEL[n.template];
    return null;
  };

  const activeNote =
    filtered.find((n) => n.id === selectedId) ?? filtered[0] ?? notes[0] ?? null;

  const handleCreate = async (tpl: NoteTemplate) => {
    const created = await addNote(tpl);
    setSelectedId(created.id);
    setFilter('all');
    setCreateMenuOpen(false);
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.24 }}
      className="grid h-[calc(100vh-88px)] min-h-[560px] grid-cols-1 gap-4 lg:grid-cols-[276px_minmax(0,1fr)]"
    >
      {/* Left Note Index */}
      <aside className="flex min-h-0 flex-col pt-1">
        <div className="mb-3 flex items-center justify-between gap-2">
          <select
            aria-label="按笔记模板筛选"
            value={filter}
            onChange={(e) => setFilter(e.target.value as 'all' | NoteTemplate)}
            className="rounded-[var(--radius-md)] bg-transparent px-1 py-1 text-xs font-semibold outline-none"
            style={{ color: 'var(--ink-primary)' }}
          >
            <option value="all">全部笔记 ({notes.length})</option>
            {TEMPLATES.map((t) => (
              <option key={t.key} value={t.key}>{NOTE_TEMPLATE_LABEL[t.key]}</option>
            ))}
          </select>

          <div className="relative">
            <motion.button
              whileTap={{ scale: 0.95 }}
              onClick={() => setCreateMenuOpen((v) => !v)}
              className="flex h-7 items-center gap-1 rounded-[var(--radius-btn)] px-2.5 text-xs font-medium hover:bg-[var(--bg-hover)]"
              style={{ color: 'var(--ink-secondary)', border: '1px solid var(--hairline-strong)' }}
            >
              <Plus size={13} />
              新建
              <ChevronDown size={12} />
            </motion.button>
            <AnimatePresence>
              {createMenuOpen && (
                <motion.div
                  initial={{ opacity: 0, y: -4, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -4, scale: 0.96 }}
                  className="absolute right-0 top-9 z-30 w-36 rounded-[var(--radius-xl)] p-1"
                  style={{
                    background: 'var(--bg-surface)',
                    border: '1px solid var(--hairline-strong)',
                    boxShadow: 'var(--shadow-float)',
                  }}
                >
                  {TEMPLATES.map((t) => (
                    <button
                      key={t.key}
                      onClick={() => void handleCreate(t.key)}
                      className="flex w-full items-center gap-2 rounded-[var(--radius-lg)] px-2.5 py-2 text-left text-xs font-medium hover:bg-[var(--bg-hover)]"
                    >
                      <span style={{ color: 'var(--accent-ink)' }}>{t.icon}</span>
                      {NOTE_TEMPLATE_LABEL[t.key]}
                    </button>
                  ))}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>

        <div className="mb-2 flex items-center gap-1.5">
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜索标题或正文"
            aria-label="搜索笔记"
            className="min-w-0 flex-1 rounded-[var(--radius-md)] px-2.5 py-1.5 text-xs outline-none placeholder:text-[var(--ink-muted)]"
          />
          <select
            aria-label="笔记排序"
            value={sortBy}
            onChange={(e) => changeSort(e.target.value as NoteSort)}
            className="shrink-0 rounded-[var(--radius-md)] px-1.5 py-1.5 text-xs outline-none"
          >
            {(Object.keys(NOTE_SORT_LABEL) as NoteSort[]).map((k) => (
              <option key={k} value={k}>
                {NOTE_SORT_LABEL[k]}
              </option>
            ))}
          </select>
        </div>
        <div className="-mx-1 flex flex-1 flex-col overflow-y-auto">
          {filtered.length === 0 && (
            <p className="px-2 py-6 text-xs" style={{ color: 'var(--ink-muted)' }}>
              {query ? '没有匹配的笔记' : '还没有笔记，点「新建」选一个模板开始'}
            </p>
          )}
          {filtered.map((n, idx) => {
            const isSel = activeNote?.id === n.id;
            const group = groupOf(n);
            const showGroup = group !== null && (idx === 0 || groupOf(filtered[idx - 1]) !== group);
            const proj = n.projectId ? projectById.get(n.projectId) : undefined;
            const stamp = sortBy === 'created' ? n.createdAt : n.updatedAt;
            return (
              <div key={n.id} className="flex flex-col">
                {showGroup && (
                  <div className="sg-label flex items-center gap-1.5 px-3 pb-1 pt-3 first:pt-1">
                    {sortBy === 'project' && (
                      <span className="h-1.5 w-1.5 rounded-[var(--radius-dot)]" style={{ background: proj?.color ?? 'var(--hairline-strong)' }} />
                    )}
                    <span className="truncate">{group}</span>
                  </div>
                )}
                <button
                  onClick={() => setSelectedId(n.id)}
                  className="relative rounded-[var(--radius-md)] px-3 py-2.5 text-left transition-colors hover:bg-[var(--bg-hover)]"
                  style={{
                    background: isSel ? 'var(--bg-surface)' : undefined,
                    boxShadow: isSel ? 'var(--shadow-card)' : undefined,
                  }}
                >
                  {/* 选中标记：只取直线段，上下各让出一个圆角，不跟着弧度弯 */}
                  {isSel && (
                    <span
                      aria-hidden="true"
                      className="absolute left-0 w-[2px]"
                      style={{ top: 'max(var(--radius-md), 6px)', bottom: 'max(var(--radius-md), 6px)', background: 'var(--accent)' }}
                    />
                  )}
                  <div className="flex items-center gap-1.5 truncate text-[13px] font-medium" style={{ color: 'var(--ink-primary)' }}>
                    <span className="shrink-0" style={{ color: 'var(--ink-muted)' }}>
                      {TEMPLATES.find((t) => t.key === n.template)?.icon}
                    </span>
                    <span className="truncate">{n.title || '未命名笔记'}</span>
                  </div>
                  <div className="num mt-1 flex items-center justify-between gap-2 text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                    <span className="flex min-w-0 items-center gap-1">
                      {proj ? (
                        <>
                          <span className="h-1.5 w-1.5 shrink-0 rounded-[var(--radius-dot)]" style={{ background: proj.color }} />
                          <span className="truncate">{proj.title}</span>
                        </>
                      ) : (
                        <span>{NOTE_TEMPLATE_LABEL[n.template]}</span>
                      )}
                    </span>
                    <span className="shrink-0">
                      {isoDateOfTs(stamp).slice(5)} {formatTimeHHMM(stamp)}
                    </span>
                  </div>
                </button>
              </div>
            );
          })}
        </div>
      </aside>

      {/* Right Editor / Preview Canvas */}
      <div
        className="sg-l1 flex min-h-0 flex-col p-5"
      >
        {!activeNote ? (
          <div className="flex flex-1 items-center justify-center text-sm" style={{ color: 'var(--ink-muted)' }}>
            选择左侧模板新建第一篇笔记或文献摘录
          </div>
        ) : (
          <>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3 pb-3" style={{ borderBottom: '1px solid var(--hairline)' }}>
              <input
                value={activeNote.title}
                onChange={(e) => void updateNote(activeNote.id, { title: e.target.value })}
                className="sg-display min-w-0 flex-1 bg-transparent text-[18px] outline-none"
                style={{ color: 'var(--ink-primary)' }}
                placeholder="笔记标题"
              />

              <div className="flex items-center gap-2">
                <select
                  value={activeNote.projectId ?? ''}
                  onChange={(e) =>
                    void updateNote(activeNote.id, { projectId: e.target.value || null })
                  }
                  className="rounded-[var(--radius-lg)] px-2.5 py-1 text-xs font-medium outline-none"
                  style={{ background: 'var(--badge-bg)', color: 'var(--ink-secondary)' }}
                >
                  <option value="">不关联项目</option>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>{p.title}</option>
                  ))}
                </select>

                <div className="flex rounded-[var(--radius-lg)] p-0.5 text-xs" style={{ background: 'var(--badge-bg)' }}>
                  {(['edit', 'split', 'preview'] as const).map((m) => (
                    <button
                      key={m}
                      onClick={() => setEditorMode(m)}
                      className="rounded-[var(--radius-md)] px-2 py-1 font-semibold"
                      style={{
                        background: editorMode === m ? 'var(--bg-surface)' : 'transparent',
                        color: editorMode === m ? 'var(--ink-primary)' : 'var(--ink-muted)',
                      }}
                    >
                      {m === 'edit' ? '编辑' : m === 'split' ? '分屏' : '预览'}
                    </button>
                  ))}
                </div>

                <button
                  onClick={() => void deleteNote(activeNote.id)}
                  className="rounded-[var(--radius-lg)] p-1.5 hover:bg-[var(--danger-soft)]"
                  style={{ color: 'var(--danger)' }}
                  aria-label="删除笔记"
                >
                  <Trash2 size={15} />
                </button>
              </div>
            </div>

            {/* Optional Literature Metadata Strip */}
            {activeNote.template === 'literature' && activeNote.literature && (
              <div
                className="mb-3 grid grid-cols-1 gap-2 rounded-[var(--radius-md)] p-2 text-xs md:grid-cols-4"
                style={{ background: 'var(--badge-bg)' }}
              >
                <input
                  value={activeNote.literature.authors}
                  onChange={(e) =>
                    void updateNote(activeNote.id, {
                      literature: { ...activeNote.literature!, authors: e.target.value },
                    })
                  }
                  placeholder="作者"
                  className="rounded-[var(--radius-lg)] px-2 py-1 outline-none"
                  style={{ background: 'var(--bg-surface)' }}
                />
                <input
                  value={activeNote.literature.doi}
                  onChange={(e) =>
                    void updateNote(activeNote.id, {
                      literature: { ...activeNote.literature!, doi: e.target.value },
                    })
                  }
                  placeholder="DOI (10.xxxx/...)"
                  className="rounded-[var(--radius-lg)] px-2 py-1 outline-none"
                  style={{ background: 'var(--bg-surface)' }}
                />
                <div className="flex items-center gap-1">
                  <input
                    value={activeNote.literature.url}
                    onChange={(e) =>
                      void updateNote(activeNote.id, {
                        literature: { ...activeNote.literature!, url: e.target.value },
                      })
                    }
                    placeholder="https://arxiv.org/..."
                    className="flex-1 rounded-[var(--radius-lg)] px-2 py-1 outline-none"
                    style={{ background: 'var(--bg-surface)' }}
                  />
                  {activeNote.literature.url && (
                    <button
                      onClick={() => void desktopBridge.openExternal(activeNote.literature!.url)}
                      className="rounded-[var(--radius-lg)] p-1.5"
                      style={{ color: 'var(--accent-ink)' }}
                      title="在浏览器打开链接"
                    >
                      <ExternalLink size={14} />
                    </button>
                  )}
                </div>
                <select
                  value={activeNote.literature.readingStatus}
                  onChange={(e) =>
                    void updateNote(activeNote.id, {
                      literature: {
                        ...activeNote.literature!,
                        readingStatus: e.target.value as ReadingStatus,
                      },
                    })
                  }
                  className="rounded-[var(--radius-lg)] px-2 py-1 font-semibold outline-none"
                  style={{ background: 'var(--bg-surface)' }}
                >
                  {(Object.keys(READING_STATUS_LABEL) as ReadingStatus[]).map((st) => (
                    <option key={st} value={st}>{READING_STATUS_LABEL[st]}</option>
                  ))}
                </select>
              </div>
            )}

            {/* Split / Edit / Preview */}
            <div className={`grid flex-1 gap-4 overflow-hidden ${editorMode === 'split' ? 'grid-cols-2' : 'grid-cols-1'}`}>
              {editorMode !== 'preview' && (
                <textarea
                  value={activeNote.content}
                  onChange={(e) => void updateNote(activeNote.id, { content: e.target.value })}
                  placeholder="支持完整 GFM Markdown 语法：标题、表格、代码块、清单与引用…"
                  className="h-full min-h-[400px] w-full resize-none bg-transparent p-1 font-mono text-[13px] leading-relaxed outline-none"
                  style={{ color: 'var(--ink-primary)' }}
                />
              )}
              {editorMode !== 'edit' && (
                <div
                  className="sg-prose h-full min-h-[400px] overflow-y-auto px-4 py-1 text-sm"
                  style={{ borderLeft: editorMode === 'split' ? '1px solid var(--hairline)' : undefined }}
                >
                  <ReactMarkdown
                    remarkPlugins={[remarkGfm, remarkBreaks]}
                    rehypePlugins={[rehypeSanitize]}
                  >
                    {activeNote.content || '*暂无正文内容*'}
                  </ReactMarkdown>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </motion.div>
  );
}
