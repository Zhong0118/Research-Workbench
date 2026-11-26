import { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkBreaks from 'remark-breaks';
import rehypeSanitize from 'rehype-sanitize';
import { Plus, Trash2, ExternalLink, BookOpen, FlaskConical, FileText, Users, ChevronDown } from 'lucide-react';
import {
  NOTE_TEMPLATE_LABEL,
  READING_STATUS_LABEL,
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

export function NotesView() {
  const { notes, projects, addNote, updateNote, deleteNote } = useSandglassStore();
  const [filter, setFilter] = useState<'all' | NoteTemplate>('all');
  const [selectedId, setSelectedId] = useState<string | null>(notes[0]?.id ?? null);
  const [editorMode, setEditorMode] = useState<'split' | 'edit' | 'preview'>('split');
  const [createMenuOpen, setCreateMenuOpen] = useState(false);

  const filtered = useMemo(
    () => (filter === 'all' ? notes : notes.filter((n) => n.template === filter)),
    [filter, notes],
  );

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
      <aside
        className="flex min-h-0 flex-col rounded-[var(--radius-lg)] p-4"
        style={{ background: 'var(--bg-surface)', border: '1px solid var(--hairline-strong)', boxShadow: 'var(--shadow-card)' }}
      >
        <div className="mb-3 flex items-center justify-between gap-2">
          <select
            aria-label="按笔记模板筛选"
            value={filter}
            onChange={(e) => setFilter(e.target.value as 'all' | NoteTemplate)}
            className="rounded-[var(--radius-lg)] px-2.5 py-1.5 text-xs font-semibold outline-none"
            style={{ background: 'var(--bg-window)', color: 'var(--ink-primary)' }}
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
              className="flex h-8 items-center gap-1 rounded-[var(--radius-lg)] px-2.5 text-xs font-semibold text-[var(--on-accent)]"
              style={{ background: 'var(--accent)' }}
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

        <div className="flex flex-1 flex-col gap-1 overflow-y-auto">
          {filtered.map((n) => {
            const isSel = activeNote?.id === n.id;
            return (
              <button
                key={n.id}
                onClick={() => setSelectedId(n.id)}
                className="rounded-[var(--radius-xl)] px-3 py-2.5 text-left transition-colors"
                style={{
                  background: isSel ? 'var(--accent-soft)' : 'transparent',
                }}
              >
                <div className="truncate text-[13px] font-semibold" style={{ color: 'var(--ink-primary)' }}>
                  {n.title || '未命名笔记'}
                </div>
                <div className="num mt-1 flex items-center justify-between text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                  <span>{NOTE_TEMPLATE_LABEL[n.template]}</span>
                  <span>
                    {isoDateOfTs(n.updatedAt).slice(5)} {formatTimeHHMM(n.updatedAt)}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </aside>

      {/* Right Editor / Preview Canvas */}
      <div
        className="flex flex-col rounded-[var(--radius-lg)] p-5"
        style={{ background: 'var(--bg-surface)', border: '1px solid var(--hairline-strong)', boxShadow: 'var(--shadow-card)' }}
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
                className="min-w-0 flex-1 bg-transparent text-base font-bold outline-none"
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
                  style={{ background: 'var(--bg-window)', color: 'var(--ink-secondary)' }}
                >
                  <option value="">不关联项目</option>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>{p.title}</option>
                  ))}
                </select>

                <div className="flex rounded-[var(--radius-lg)] p-0.5 text-xs" style={{ background: 'var(--bg-window)' }}>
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
                className="mb-3 grid grid-cols-1 gap-2 rounded-[var(--radius-xl)] p-3 text-xs md:grid-cols-4"
                style={{ background: 'var(--bg-window)' }}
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
                  className="h-full min-h-[400px] w-full resize-none rounded-[var(--radius-xl)] p-3.5 font-mono text-[13px] leading-relaxed outline-none"
                  style={{ background: 'var(--bg-window)', color: 'var(--ink-primary)' }}
                />
              )}
              {editorMode !== 'edit' && (
                <div
                  className="sg-prose h-full min-h-[400px] overflow-y-auto rounded-[var(--radius-xl)] p-4 text-sm"
                  style={{ background: 'var(--bg-elevated)' }}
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
