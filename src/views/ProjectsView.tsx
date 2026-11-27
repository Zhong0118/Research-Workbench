import { useEffect, useMemo, useState } from 'react';
import {
  DndContext,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import { CSS } from '@dnd-kit/utilities';
import { motion } from 'framer-motion';
import {
  Plus,
  X,
  Check,
  Trash2,
  Flag,
  GripVertical,
  FolderOpen,
  ExternalLink,
  Copy,
  PackageCheck,
  Play,
  Link2,
  Building2,
  FileCode2,
} from 'lucide-react';
import { computeProjectHealth, type ProjectHealthItem } from '../domain/telemetry';
import {
  DELIVERABLE_STATUS_LABEL,
  LINK_KIND_LABEL,
  PROJECT_STATUS_LABEL,
  TASK_BOARD_LABEL,
  type DeliverableStatus,
  type ProjectLink,
  type ProjectStatus,
  type Task,
  type TaskBoardStatus,
} from '../domain/types';
import { PROJECT_COLOR_SLOTS } from '../domain/projectColors';
import { desktopBridge } from '../platform/desktop';
import { useSandglassStore } from '../store/useSandglassStore';
import { buildProjectPhaseReportMarkdown } from '../utils/artifactExport';
import { formatHoursShort, shiftIso, todayIso } from '../utils/date';
import { Dialog } from '../components/Dialog';
import { PixelMeter } from '../components/PixelMeter';
import { DeliverableChip, MilestoneChip, PriorityMark } from '../components/EntityChip';
import { phaseCode, phaseName } from '../domain/phase';

const BOARD_COLS: TaskBoardStatus[] = ['todo', 'doing', 'review', 'done'];
const PROJECT_STATUSES: ProjectStatus[] = ['planned', 'active', 'blocked', 'done'];
const TAG_PRESETS = ['科研', '论文', '开发', '工程', '学习', '通用'];
const COLOR_PRESETS = PROJECT_COLOR_SLOTS;
const TEMPLATE_OPTIONS: Array<{ key: 'paper' | 'dev' | 'study' | 'general'; label: string }> = [
  { key: 'paper', label: '论文与实验' },
  { key: 'dev', label: '系统开发交付' },
  { key: 'study', label: '精读与复现' },
  { key: 'general', label: '通用长期项目' },
];
const DELIVERABLE_TONE: Record<DeliverableStatus, { bg: string; fg: string }> = {
  not_started: { bg: 'var(--badge-bg)', fg: 'var(--ink-muted)' },
  in_progress: { bg: 'var(--accent-soft)', fg: 'var(--accent-ink)' },
  review: { bg: 'var(--warning-soft)', fg: 'var(--warning)' },
  delivered: { bg: 'var(--success-soft)', fg: 'var(--success)' },
  rework: { bg: 'var(--danger-soft)', fg: 'var(--danger)' },
};

function TaskBoardCard({
  task,
  milestoneLabel,
  deliverableLabel,
  color,
  onEdit,
  onFocus,
}: {
  task: Task;
  milestoneLabel: string | null;
  deliverableLabel: string | null;
  color: string;
  onEdit: () => void;
  onFocus: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: task.id,
  });
  const doneSubs = task.subtasks.filter((s) => s.done).length;

  return (
    <div
      ref={setNodeRef}
      style={{
        transform: CSS.Translate.toString(transform),
        background: 'var(--bg-surface)',
        border: '1px solid var(--hairline)',
        boxShadow: isDragging ? 'var(--shadow-float)' : 'none',
        opacity: isDragging ? 0.85 : 1,
      }}
      className="rounded-[var(--radius-md)] p-3 transition-shadow hover:border-[var(--hairline-strong)]"
    >
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-1">
          {milestoneLabel && <MilestoneChip label={milestoneLabel} color={color} />}
          {task.priority === 'high' && <PriorityMark />}
        </div>
        <button
          {...listeners}
          {...attributes}
          aria-label={`拖动任务 ${task.title}`}
          className="shrink-0 cursor-grab rounded p-0.5 active:cursor-grabbing"
          style={{ color: 'var(--ink-muted)' }}
        >
          <GripVertical size={13} />
        </button>
      </div>

      <button
        type="button"
        onClick={onEdit}
        className={`mb-2 block text-left text-[13.5px] font-semibold leading-snug hover:text-[var(--accent-ink)] ${
          task.done ? 'line-through opacity-65' : ''
        }`}
      >
        {task.title}
      </button>

      {deliverableLabel && (
        <div className="mb-2 flex min-w-0">
          <DeliverableChip label={deliverableLabel} />
        </div>
      )}

      <div
        className="font-mono-num flex items-center justify-between pt-2 text-[11px]"
        style={{ borderTop: '1px solid var(--hairline)', color: 'var(--ink-muted)' }}
      >
        <div className="flex items-center gap-2">
          {task.subtasks.length > 0 && (
            <span>
              子步 {doneSubs}/{task.subtasks.length}
            </span>
          )}
          <span>{task.actualMinutes > 0 ? `${task.actualMinutes}m` : `${task.estimatedMinutes}m`}</span>
          {task.dueDate && <span>{task.dueDate.slice(5)}</span>}
        </div>
        {!task.done && (
          <button
            type="button"
            onClick={onFocus}
            title="开始专注此任务"
            className="flex h-5 items-center gap-1 rounded-[var(--radius-sm)] px-1.5 font-sans font-semibold hover:bg-[var(--accent-soft)] hover:text-[var(--accent-ink)]"
            style={{ background: 'var(--badge-bg)', color: 'var(--ink-secondary)' }}
          >
            <Play size={9} />
            专注
          </button>
        )}
      </div>
    </div>
  );
}

/** 项目标签：可点击切换，也可横向拖拽调整项目顺序（全应用共用这一顺序） */
function ProjectTab({
  item,
  selected,
  onSelect,
}: {
  item: ProjectHealthItem;
  selected: boolean;
  onSelect: () => void;
}) {
  const id = `ptab:${item.project.id}`;
  const drag = useDraggable({ id });
  const drop = useDroppable({ id });
  const setRef = (el: HTMLElement | null) => {
    drag.setNodeRef(el);
    drop.setNodeRef(el);
  };
  const x = drag.transform?.x ?? 0;
  return (
    <button
      ref={setRef}
      type="button"
      onClick={onSelect}
      {...drag.attributes}
      {...drag.listeners}
      title="点击切换；按住拖动可调整项目顺序"
      className="relative flex shrink-0 items-center gap-2 px-3 pb-2.5 pt-1 text-[13px] transition-colors hover:text-[var(--ink-primary)]"
      style={{
        color: selected ? 'var(--ink-primary)' : 'var(--ink-muted)',
        fontWeight: selected ? 600 : 500,
        opacity: drag.isDragging ? 0.85 : item.project.status === 'done' && !selected ? 0.6 : 1,
        transform: x ? `translate3d(${x}px, 0, 0)` : undefined,
        zIndex: drag.isDragging ? 20 : undefined,
        cursor: drag.isDragging ? 'grabbing' : undefined,
        background: drag.isDragging ? 'var(--bg-surface)' : undefined,
        boxShadow: drag.isDragging
          ? 'var(--shadow-float)'
          : drop.isOver
            ? 'inset 2px 0 0 var(--accent)'
            : undefined,
        borderRadius: 'var(--radius-sm)',
      }}
    >
      <span className="h-2 w-2 rounded-[var(--radius-dot)]" style={{ background: item.project.color }} />
      <span className="max-w-[170px] truncate">{item.project.title}</span>
      <span className="font-mono-num text-[11px]" style={{ color: 'var(--ink-muted)' }}>
        {item.progressPercent}%
      </span>
      {selected && !drag.isDragging && (
        <motion.span
          layoutId="project-tab-underline"
          transition={{ duration: 0.2 }}
          className="absolute inset-x-2 -bottom-px h-[2px] rounded-[var(--radius-bar)]"
          style={{ background: item.project.color }}
        />
      )}
    </button>
  );
}

function TaskBoardColumn({
  status,
  tasks,
  milestoneMap,
  deliverableMap,
  color,
  onEdit,
  onFocus,
  onAdd,
}: {
  status: TaskBoardStatus;
  tasks: Task[];
  milestoneMap: Map<string, string>;
  deliverableMap: Map<string, string>;
  color: string;
  onEdit: (id: string) => void;
  onFocus: (id: string) => void;
  onAdd: () => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: `board:${status}` });
  return (
    <div
      ref={setNodeRef}
      className="flex min-h-[420px] flex-col gap-2 rounded-[var(--radius-lg)] p-1.5 transition-colors"
      style={{
        background: isOver ? 'var(--accent-soft)' : 'transparent',
        outline: isOver ? '1.5px dashed var(--accent)' : '1.5px dashed transparent',
      }}
    >
      <div className="flex items-center justify-between px-1 pb-1">
        <span className="sg-label flex items-baseline gap-1.5">
          {TASK_BOARD_LABEL[status]}
          <span className="font-mono-num">{tasks.length}</span>
        </span>
        <div className="flex items-center gap-1.5">
          {status === 'todo' && (
            <button
              type="button"
              onClick={onAdd}
              className="flex h-5 w-5 items-center justify-center rounded-[var(--radius-sm)] hover:bg-[var(--bg-hover)]"
              style={{ color: 'var(--ink-muted)' }}
              aria-label="在此列新建任务"
            >
              <Plus size={13} />
            </button>
          )}
        </div>
      </div>

      {tasks.map((t) => (
        <TaskBoardCard
          key={t.id}
          task={t}
          milestoneLabel={t.milestoneId ? milestoneMap.get(t.milestoneId) ?? null : null}
          deliverableLabel={t.deliverableId ? deliverableMap.get(t.deliverableId) ?? null : null}
          color={color}
          onEdit={() => onEdit(t.id)}
          onFocus={() => onFocus(t.id)}
        />
      ))}

      {tasks.length === 0 && (
        <div
          className="rounded-[var(--radius-md)] py-8 text-center text-[11.5px]"
          style={{ color: 'var(--ink-muted)', border: '1px dashed var(--hairline-strong)' }}
        >
          拖入卡片切至「{TASK_BOARD_LABEL[status]}」
        </div>
      )}
    </div>
  );
}

export function ProjectsView() {
  const {
    projects,
    tasks,
    focusSessions,
    selectedProjectId,
    setSelectedProjectId,
    setView,
    openTaskDialog,
    startFocus,
    addProject,
    updateProject,
    moveProject,
    deleteProject,
    addMilestone,
    updateMilestone,
    toggleMilestone,
    deleteMilestone,
    addDeliverable,
    updateDeliverable,
    deleteDeliverable,
    addProjectLink,
    removeProjectLink,
    addLocalResource,
    removeLocalResource,
    moveTaskBoardStatus,
    showToast,
  } = useSandglassStore();

  const [studioTab, setStudioTab] = useState<'board' | 'milestones' | 'context'>('board');
  const [milestoneFilter, setMilestoneFilter] = useState<string>('all');
  const pendingMilestoneFilter = useSandglassStore((s) => s.pendingMilestoneFilter);
  const consumeMilestoneFilter = useSandglassStore((s) => s.consumeMilestoneFilter);
  // 从首页阶段胶囊 / 时间轴跳转过来：带上阶段筛选并切到任务板
  useEffect(() => {
    if (!pendingMilestoneFilter) return;
    setMilestoneFilter(pendingMilestoneFilter);
    setStudioTab('board');
    consumeMilestoneFilter();
  }, [consumeMilestoneFilter, pendingMilestoneFilter]);

  // Centered Dialog toggles
  const [showCreateProject, setShowCreateProject] = useState(false);
  const [showAddMilestone, setShowAddMilestone] = useState(false);
  const [showAddDeliverable, setShowAddDeliverable] = useState(false);

  // Create Project Dialog state
  const [newTitle, setNewTitle] = useState('');
  const [newStakeholder, setNewStakeholder] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newTag, setNewTag] = useState('科研');
  const [newColor, setNewColor] = useState(COLOR_PRESETS[0]);
  const [newStart, setNewStart] = useState(todayIso());
  const [newDeadline, setNewDeadline] = useState(shiftIso(todayIso(), 21));
  const [newTemplate, setNewTemplate] = useState<'paper' | 'dev' | 'study' | 'general'>('paper');

  // Add Milestone Dialog state
  const [msTitle, setMsTitle] = useState('');
  const [msStart, setMsStart] = useState(todayIso());
  const [msEnd, setMsEnd] = useState(shiftIso(todayIso(), 7));

  // Add Deliverable Dialog state
  const [delTitle, setDelTitle] = useState('');
  const [delMsId, setDelMsId] = useState<string>('');
  const [delTargetDate, setDelTargetDate] = useState(shiftIso(todayIso(), 7));
  const [delLocalPath, setDelLocalPath] = useState('');
  const [delLinkUrl, setDelLinkUrl] = useState('');

  // Context inline forms
  const [linkLabel, setLinkLabel] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [linkKind, setLinkKind] = useState<ProjectLink['kind']>('repo');
  const [pathLabel, setPathLabel] = useState('');
  const [pathValue, setPathValue] = useState('');
  const [pathKind, setPathKind] = useState<'folder' | 'file'>('folder');

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));

  const healthList = useMemo(
    () => computeProjectHealth(projects, tasks, focusSessions),
    [focusSessions, projects, tasks],
  );

  const activeHealth =
    healthList.find((h) => h.project.id === selectedProjectId) ?? healthList[0] ?? null;
  const activeProject = activeHealth?.project ?? null;

  const projectTasks = useMemo(
    () => (activeProject ? tasks.filter((t) => t.projectId === activeProject.id) : []),
    [activeProject, tasks],
  );

  const boardTasks = useMemo(
    () =>
      milestoneFilter === 'all'
        ? projectTasks
        : projectTasks.filter((t) => t.milestoneId === milestoneFilter),
    [milestoneFilter, projectTasks],
  );

  const milestoneMap = useMemo(() => {
    const map = new Map<string, string>();
    if (!activeProject) return map;
    activeProject.milestones.forEach((m, idx) => {
      const name = phaseName(m.title);
      map.set(m.id, `${phaseCode(idx)} · ${name.length > 8 ? `${name.slice(0, 8)}…` : name}`);
    });
    return map;
  }, [activeProject]);

  const deliverableMap = useMemo(() => {
    const map = new Map<string, string>();
    if (!activeProject) return map;
    for (const d of activeProject.deliverables) {
      map.set(d.id, d.title);
    }
    return map;
  }, [activeProject]);

  const handleProjectDragEnd = (event: DragEndEvent) => {
    const a = String(event.active.id);
    const o = String(event.over?.id ?? '');
    if (!a.startsWith('ptab:') || !o.startsWith('ptab:')) return;
    void moveProject(a.slice(5), o.slice(5));
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const overId = String(event.over?.id ?? '');
    if (!overId.startsWith('board:')) return;
    const nextStatus = overId.slice(6) as TaskBoardStatus;
    void moveTaskBoardStatus(String(event.active.id), nextStatus);
  };

  const handleOpenLocalPath = async (path: string) => {
    const res = await desktopBridge.openLocalPath(path);
    showToast(res.message);
  };

  const handlePickNativePath = async (directory: boolean) => {
    const picked = await desktopBridge.pickLocalPath(directory);
    if (picked) {
      setPathValue(picked);
      setPathKind(directory ? 'folder' : 'file');
      if (!pathLabel) {
        setPathLabel(picked.split('/').pop() || (directory ? '本地目录' : '本地文件'));
      }
    } else {
      showToast('浏览器预览模式下请直接粘贴本机路径；打包后的桌面端支持原生系统选择器');
    }
  };

  const handleCopyPhaseReport = async (milestoneId?: string | null) => {
    if (!activeProject) return;
    const md = buildProjectPhaseReportMarkdown(activeProject, tasks, focusSessions, milestoneId);
    try {
      await navigator.clipboard.writeText(md);
      showToast('已复制结构化阶段汇报 Markdown 到剪贴板');
    } catch {
      const saved = await desktopBridge.saveTextFile(`report-${activeProject.id}.md`, md);
      if (saved) showToast(`已导出阶段汇报：${saved}`);
    }
  };

  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    await addProject({
      title: newTitle,
      stakeholder: newStakeholder,
      description: newDesc,
      tag: newTag,
      color: newColor,
      startDate: newStart,
      deadline: newDeadline || null,
      template: newTemplate,
    });
    setNewTitle('');
    setNewStakeholder('');
    setNewDesc('');
    setShowCreateProject(false);
    setMilestoneFilter('all');
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18 }}
      className="flex flex-col gap-4"
    >
      {/* ==================== 项目切换：L0 下划线标签 ==================== */}
      <div className="flex items-end justify-between gap-3" style={{ borderBottom: '1px solid var(--hairline)' }}>
        <DndContext sensors={sensors} onDragEnd={handleProjectDragEnd}>
          <div className="-mb-px flex min-w-0 gap-0.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {healthList.map((h) => (
              <ProjectTab
                key={h.project.id}
                item={h}
                selected={activeProject?.id === h.project.id}
                onSelect={() => {
                  setSelectedProjectId(h.project.id);
                  setMilestoneFilter('all');
                }}
              />
            ))}
          </div>
        </DndContext>

        <button
          type="button"
          onClick={() => setShowCreateProject(true)}
          className="mb-2 flex h-7 shrink-0 items-center gap-1 rounded-[var(--radius-btn)] px-2.5 text-xs font-medium hover:bg-[var(--bg-hover)]"
          style={{ color: 'var(--ink-secondary)' }}
        >
          <Plus size={13} />
          新建项目
        </button>
      </div>

      {!activeProject || !activeHealth ? (
        <div className="flex flex-col items-center gap-3 py-20 text-center text-sm" style={{ color: 'var(--ink-muted)' }}>
          还没有项目。一个长期目标（一篇论文、一次交付、一门课）就是一条项目轨道。
          <button
            type="button"
            onClick={() => setShowCreateProject(true)}
            className="px-btn-primary flex h-9 items-center gap-1.5 rounded-[var(--radius-btn)] px-4 text-xs font-semibold"
            style={{ background: 'var(--accent)' }}
          >
            <Plus size={14} />
            新建第一个项目
          </button>
        </div>
      ) : (
        <>
          {/* ==================== PROJECT STUDIO HEADER & WORKSPACE CONTEXT STRIP ==================== */}
          <section className="pt-1">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="min-w-0 flex-1">
                <div className="mb-1.5 flex flex-wrap items-center gap-2">
                  <span
                    title="分类标签：用于首页筛选"
                    className="rounded-[var(--radius-sm)] px-2 py-0.5 text-[11px] font-semibold"
                    style={{ background: 'var(--accent-soft)', color: 'var(--accent-ink)' }}
                  >
                    #{activeProject.tag}
                  </span>
                  {activeProject.stakeholder && (
                    <span
                      className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] px-2 py-0.5 text-[11px] font-medium"
                      style={{ background: 'var(--badge-bg)', color: 'var(--ink-secondary)' }}
                    >
                      <Building2 size={11} />
                      <span style={{ color: 'var(--ink-muted)' }}>服务对象</span>
                      {activeProject.stakeholder}
                    </span>
                  )}
                  <span className="font-mono-num text-xs" style={{ color: 'var(--ink-muted)' }}>
                    {activeProject.startDate} ~ {activeProject.deadline ?? '持续'} · 投入{' '}
                    {formatHoursShort(activeHealth.totalFocusMinutes)}
                  </span>
                </div>
                <h2 className="sg-display text-[22px] leading-tight tracking-[-0.01em]">{activeProject.title}</h2>
                {activeProject.description && (
                  <p className="mt-1 text-xs leading-relaxed" style={{ color: 'var(--ink-secondary)' }}>
                    {activeProject.description}
                  </p>
                )}
                <div className="mt-3 flex flex-wrap items-center gap-1.5">
                  {activeProject.localPaths.map((lp) => (
                    <button
                      key={lp.id}
                      type="button"
                      onClick={() => void handleOpenLocalPath(lp.path)}
                      title={`点击打开：${lp.path}`}
                      className="flex h-7 items-center gap-1.5 rounded-[var(--radius-sm)] px-2.5 text-xs font-medium hover:bg-[var(--bg-hover)]"
                      style={{ background: 'var(--badge-bg)', color: 'var(--ink-primary)' }}
                    >
                      {lp.kind === 'folder' ? (
                        <FolderOpen size={12} style={{ color: 'var(--accent)' }} />
                      ) : (
                        <FileCode2 size={12} style={{ color: 'var(--accent)' }} />
                      )}
                      <span>{lp.label}</span>
                    </button>
                  ))}
                  {activeProject.links.map((lnk) => (
                    <button
                      key={lnk.id}
                      type="button"
                      onClick={() => void desktopBridge.openExternal(lnk.url)}
                      title={lnk.url}
                      className="flex h-7 items-center gap-1.5 rounded-[var(--radius-sm)] px-2.5 text-xs font-medium hover:bg-[var(--accent-soft)]"
                      style={{ background: 'var(--badge-bg)', color: 'var(--accent-ink)' }}
                    >
                      <ExternalLink size={12} />
                      <span>{lnk.label}</span>
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setStudioTab('context')}
                    className="flex h-7 items-center gap-1 rounded-[var(--radius-sm)] px-2 text-xs font-medium hover:bg-[var(--bg-hover)]"
                    style={{ color: 'var(--ink-muted)' }}
                  >
                    <Plus size={12} />
                    绑定路径 / 链接
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="flex rounded-[var(--radius-md)] p-0.5 text-xs" style={{ background: 'var(--badge-bg)' }}>
                  {PROJECT_STATUSES.map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => void updateProject(activeProject.id, { status: st })}
                      className="rounded-[var(--radius-sm)] px-2 py-1 font-medium transition-colors"
                      style={{
                        background: activeProject.status === st ? 'var(--bg-surface)' : 'transparent',
                        color: activeProject.status === st ? 'var(--ink-primary)' : 'var(--ink-muted)',
                      }}
                    >
                      {PROJECT_STATUS_LABEL[st]}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => void handleCopyPhaseReport(null)}
                  className="sg-link flex h-8 items-center gap-1 px-1"
                  title="复制结构化项目汇报（Markdown）"
                >
                  <Copy size={12} />
                  复制项目汇报
                </button>
              </div>
            </div>

            {/* 视角切换：独立一行，与上方的现场链接分开 */}
            <div className="mt-4 flex items-end gap-1" style={{ borderBottom: '1px solid var(--hairline)' }}>
              {(
                [
                  { key: 'board', label: '阶段任务板', count: projectTasks.length },
                  { key: 'milestones', label: '阶段与交付', count: activeProject.milestones.length },
                  { key: 'context', label: '对象与现场资料', count: null },
                ] as const
              ).map((tab) => {
                const on = studioTab === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setStudioTab(tab.key)}
                    className="relative -mb-px flex items-center gap-1.5 px-3 pb-2 pt-1 text-[13px] transition-colors hover:text-[var(--ink-primary)]"
                    style={{ color: on ? 'var(--ink-primary)' : 'var(--ink-muted)', fontWeight: on ? 600 : 500 }}
                  >
                    {tab.label}
                    {tab.count !== null && (
                      <span className="font-mono-num rounded-[var(--radius-sm)] px-1 text-[10.5px]" style={{ background: 'var(--badge-bg)' }}>
                        {tab.count}
                      </span>
                    )}
                    {on && (
                      <motion.span
                        layoutId="studio-tab-underline"
                        transition={{ duration: 0.18 }}
                        className="absolute inset-x-2 -bottom-px h-[2px] rounded-[var(--radius-bar)]"
                        style={{ background: 'var(--accent)' }}
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </section>

          {/* ==================== PERSPECTIVE 1: TRELLO PHASE TASK BOARD ==================== */}
          {studioTab === 'board' && (
            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setMilestoneFilter('all')}
                    className="rounded-[var(--radius-sm)] px-2.5 py-1 text-xs font-medium"
                    style={{
                      background: milestoneFilter === 'all' ? 'var(--accent-soft)' : 'transparent',
                      color: milestoneFilter === 'all' ? 'var(--accent-ink)' : 'var(--ink-secondary)',
                    }}
                  >
                    全部阶段
                  </button>
                  {activeProject.milestones.map((ms, idx) => (
                    <button
                      key={ms.id}
                      type="button"
                      onClick={() => setMilestoneFilter(ms.id)}
                      className="flex items-center gap-1 rounded-[var(--radius-sm)] px-2.5 py-1 text-xs font-medium"
                      style={{
                        background: milestoneFilter === ms.id ? `color-mix(in srgb, ${activeProject.color} 14%, transparent)` : 'transparent',
                        boxShadow: milestoneFilter === ms.id ? `inset 0 0 0 1px color-mix(in srgb, ${activeProject.color} 50%, transparent)` : undefined,
                        color: milestoneFilter === ms.id ? 'var(--ink-primary)' : ms.done ? 'var(--ink-muted)' : 'var(--ink-secondary)',
                      }}
                    >
                      {ms.done ? (
                        <Check size={11} strokeWidth={3} style={{ color: activeProject.color }} />
                      ) : (
                        <Flag size={10} strokeWidth={2.4} style={{ color: activeProject.color }} />
                      )}
                      <span className="font-bold">{phaseCode(idx)}</span>
                      <span>{phaseName(ms.title)}</span>
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() =>
                    openTaskDialog({
                      defaultProjectId: activeProject.id,
                      defaultMilestoneId:
                        milestoneFilter !== 'all'
                          ? milestoneFilter
                          : activeProject.milestones.find((m) => !m.done)?.id ?? null,
                    })
                  }
                  className="px-btn-primary flex h-8 items-center gap-1.5 rounded-[var(--radius-btn)] px-3 text-xs font-semibold"
                  style={{ background: 'var(--accent)' }}
                >
                  <Plus size={13} />
                  新建任务
                </button>
              </div>

              <DndContext sensors={sensors} onDragEnd={handleDragEnd}>
                <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 xl:grid-cols-4">
                  {BOARD_COLS.map((status) => (
                    <TaskBoardColumn
                      key={status}
                      status={status}
                      tasks={boardTasks.filter((t) => t.boardStatus === status)}
                      milestoneMap={milestoneMap}
                      deliverableMap={deliverableMap}
                      color={activeProject.color}
                      onEdit={(id) => openTaskDialog({ taskId: id })}
                      onFocus={(id) => {
                        startFocus(id, 'pomodoro');
                        setView('today');
                      }}
                      onAdd={() =>
                        openTaskDialog({
                          defaultProjectId: activeProject.id,
                          defaultMilestoneId:
                            milestoneFilter !== 'all'
                              ? milestoneFilter
                              : activeProject.milestones.find((m) => !m.done)?.id ?? null,
                        })
                      }
                    />
                  ))}
                </div>
              </DndContext>
            </div>
          )}

          {/* ==================== PERSPECTIVE 2: MILESTONES, DELIVERABLES & PHASE SUMMARIES ==================== */}
          {studioTab === 'milestones' && (
            <div className="flex flex-col gap-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs" style={{ color: 'var(--ink-muted)' }}>
                  每个阶段：起止节点 · 要交付什么 · 阶段结论
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setDelMsId(activeProject.milestones.find((m) => !m.done)?.id ?? '');
                      setShowAddDeliverable(true);
                    }}
                    className="px-btn flex h-8 items-center gap-1.5 rounded-[var(--radius-md)] px-3 text-xs font-semibold"
                    style={{ background: 'var(--bg-surface)', color: 'var(--ink-primary)' }}
                  >
                    <PackageCheck size={13} />
                    新增交付物
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowAddMilestone(true)}
                    className="px-btn-primary flex h-8 items-center gap-1.5 rounded-[var(--radius-md)] px-3 text-xs font-semibold text-[var(--on-accent)]"
                    style={{ background: 'var(--accent)' }}
                  >
                    <Flag size={13} />
                    新增阶段
                  </button>
                </div>
              </div>

              {activeProject.milestones.map((ms, idx) => {
                const msTasks = projectTasks.filter((t) => t.milestoneId === ms.id);
                const msDone = msTasks.filter((t) => t.done).length;
                const msPct = ms.done
                  ? 100
                  : msTasks.length === 0
                    ? 0
                    : Math.round((msDone / msTasks.length) * 100);
                const msDeliverables = activeProject.deliverables.filter((d) => d.milestoneId === ms.id);

                return (
                  <div
                    key={ms.id}
                    className="sg-row py-5"
                    style={{ opacity: ms.done ? 0.78 : 1 }}
                  >
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <button
                          type="button"
                          onClick={() => void toggleMilestone(activeProject.id, ms.id)}
                          aria-label={ms.done ? '标记阶段未完成' : '标记阶段完成'}
                          className="flex h-5 w-5 items-center justify-center rounded-[var(--radius-sm)] border-[1.5px]"
                          style={{
                            borderColor: ms.done ? 'var(--success)' : 'var(--hairline-strong)',
                            background: ms.done ? 'var(--success)' : 'transparent',
                            color: 'var(--on-accent)',
                          }}
                        >
                          {ms.done && <Check size={11} strokeWidth={3} />}
                        </button>
                        <MilestoneChip label={phaseCode(idx)} color={activeProject.color} />
                        <h3 className="sg-display text-[15px]">{phaseName(ms.title)}</h3>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-mono-num" style={{ color: 'var(--ink-muted)' }}>
                          {ms.startDate} ~ {ms.date} · 任务 {msDone}/{msTasks.length}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            openTaskDialog({
                              defaultProjectId: activeProject.id,
                              defaultMilestoneId: ms.id,
                            })
                          }
                          className="rounded-[var(--radius-sm)] px-2 py-1 font-medium hover:bg-[var(--bg-hover)]"
                          style={{ background: 'var(--badge-bg)', color: 'var(--ink-primary)' }}
                        >
                          + 添小任务
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleCopyPhaseReport(ms.id)}
                          className="flex items-center gap-1 rounded-[var(--radius-sm)] px-2 py-1 font-medium hover:bg-[var(--accent-soft)]"
                          style={{ background: 'var(--accent-soft)', color: 'var(--accent-ink)' }}
                        >
                          <Copy size={11} />
                          阶段汇报
                        </button>
                        <button
                          type="button"
                          onClick={() => void deleteMilestone(activeProject.id, ms.id)}
                          className="rounded-[var(--radius-sm)] p-1 hover:bg-[var(--danger-soft)]"
                          style={{ color: 'var(--danger)' }}
                          aria-label="删除阶段"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>

                    <div className="mb-4 max-w-sm">
                      <PixelMeter
                        blocks={20}
                        height={7}
                        value={msPct}
                        color={ms.done ? 'var(--success)' : activeProject.color}
                      />
                    </div>

                    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.25fr)_minmax(280px,0.9fr)]">
                      {/* Phase Deliverables */}
                      <div>
                        <div className="sg-label mb-2">
                          本阶段交付物 {msDeliverables.length}
                        </div>
                        {msDeliverables.length === 0 ? (
                          <div
                            className="rounded-[var(--radius-md)] p-3 text-xs"
                            style={{ background: 'var(--badge-bg)', color: 'var(--ink-muted)' }}
                          >
                            暂无挂接交付物，可点击右上角「新增交付物」明确该阶段要交付的文档、代码或报告
                          </div>
                        ) : (
                          <div className="flex flex-col gap-2.5">
                            {msDeliverables.map((del) => {
                              const tone = DELIVERABLE_TONE[del.status];
                              return (
                                <div key={del.id} className="sg-row pb-2.5">
                                  <div className="mb-1.5 flex items-center justify-between gap-2">
                                    <span className="flex min-w-0 items-center gap-1.5 text-[13px] font-semibold">
                                      <PackageCheck size={13} className="shrink-0" style={{ color: 'var(--ink-muted)' }} />
                                      <span className="truncate">{del.title}</span>
                                    </span>
                                    <div className="flex shrink-0 items-center gap-1.5">
                                      <select
                                        value={del.status}
                                        onChange={(e) =>
                                          void updateDeliverable(activeProject.id, del.id, {
                                            status: e.target.value as DeliverableStatus,
                                          })
                                        }
                                        aria-label={`验收状态：${del.title}`}
                                        className="cursor-pointer appearance-none rounded-[var(--radius-sm)] px-2 py-0.5 text-center text-[11px] font-semibold outline-none"
                                        style={{ background: tone.bg, color: tone.fg }}
                                      >
                                        {(Object.keys(DELIVERABLE_STATUS_LABEL) as DeliverableStatus[]).map((st) => (
                                          <option key={st} value={st}>
                                            {DELIVERABLE_STATUS_LABEL[st]}
                                          </option>
                                        ))}
                                      </select>
                                      {del.localPath && (
                                        <button
                                          type="button"
                                          onClick={() => void handleOpenLocalPath(del.localPath)}
                                          title={`打开本地文件：${del.localPath}`}
                                          className="rounded p-1 hover:bg-[var(--bg-surface)]"
                                          style={{ color: 'var(--accent-ink)' }}
                                        >
                                          <FolderOpen size={12} />
                                        </button>
                                      )}
                                      {del.linkUrl && (
                                        <button
                                          type="button"
                                          onClick={() => void desktopBridge.openExternal(del.linkUrl)}
                                          title={del.linkUrl}
                                          className="rounded p-1 hover:bg-[var(--bg-surface)]"
                                          style={{ color: 'var(--accent-ink)' }}
                                        >
                                          <ExternalLink size={12} />
                                        </button>
                                      )}
                                      <button
                                        type="button"
                                        onClick={() => void deleteDeliverable(activeProject.id, del.id)}
                                        className="rounded p-1 hover:bg-[var(--danger-soft)]"
                                        style={{ color: 'var(--danger)' }}
                                        aria-label="删除交付物"
                                      >
                                        <X size={12} />
                                      </button>
                                    </div>
                                  </div>
                                  <input
                                    value={del.outcomeNote}
                                    onChange={(e) =>
                                      void updateDeliverable(activeProject.id, del.id, {
                                        outcomeNote: e.target.value,
                                      })
                                    }
                                    placeholder="填写交付结果、量化指标或验收反馈…"
                                    className="w-full rounded-[var(--radius-sm)] px-2 py-1 text-xs outline-none"
                                    style={{ color: 'var(--ink-secondary)' }}
                                  />
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      {/* Phase Summary Editor */}
                      <div>
                        <div className="sg-label mb-2">
                          阶段结论 · 自动保存
                        </div>
                        <textarea
                          value={ms.summary}
                          onChange={(e) =>
                            void updateMilestone(activeProject.id, ms.id, { summary: e.target.value })
                          }
                          rows={4}
                          placeholder="记录本阶段的关键结论、实验数据变化、客户反馈或遗留卡点…"
                          className="w-full rounded-[var(--radius-md)] p-3 text-xs leading-relaxed outline-none"
                          style={{ background: 'var(--bg-surface)', border: '1px solid var(--hairline)', color: 'var(--ink-primary)' }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* ==================== PERSPECTIVE 3: STAKEHOLDER, LOCAL PATHS & LINKS ==================== */}
          {studioTab === 'context' && (
            <div className="grid grid-cols-1 gap-10 pt-2 xl:grid-cols-2">
              {/* Project Identity & Resume Context */}
              <div
                className="sg-l2"
              >
                <h3 className="sg-section-title mb-3.5">项目信息与服务对象</h3>
                <div className="flex flex-col gap-3 text-xs">
                  <div>
                    <label className="mb-1 block font-medium" style={{ color: 'var(--ink-muted)' }}>
                      项目名称
                    </label>
                    <input
                      value={activeProject.title}
                      onChange={(e) => void updateProject(activeProject.id, { title: e.target.value })}
                      className="w-full rounded-[var(--radius-md)] px-3 py-2 text-sm font-semibold outline-none"
                      style={{ background: 'var(--badge-bg)', color: 'var(--ink-primary)' }}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-medium" style={{ color: 'var(--ink-muted)' }}>
                      服务对象 / 投稿目标（为谁做、交给谁）
                    </label>
                    <input
                      value={activeProject.stakeholder}
                      onChange={(e) =>
                        void updateProject(activeProject.id, { stakeholder: e.target.value })
                      }
                      placeholder="例如：星辰制造企业（客户交付）/ NeurIPS 2026 投稿 / 课题组内部"
                      className="w-full rounded-[var(--radius-md)] px-3 py-2 text-xs outline-none"
                      style={{ background: 'var(--badge-bg)', color: 'var(--ink-primary)' }}
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="mb-1 block font-medium" style={{ color: 'var(--ink-muted)' }}>
                        起始日期
                      </label>
                      <input
                        type="date"
                        value={activeProject.startDate}
                        onChange={(e) =>
                          void updateProject(activeProject.id, { startDate: e.target.value })
                        }
                        className="font-mono-num w-full rounded-[var(--radius-md)] px-2.5 py-2 text-xs outline-none"
                        style={{ background: 'var(--badge-bg)', color: 'var(--ink-primary)' }}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block font-medium" style={{ color: 'var(--ink-muted)' }}>
                        目标截止日期
                      </label>
                      <input
                        type="date"
                        value={activeProject.deadline ?? ''}
                        onChange={(e) =>
                          void updateProject(activeProject.id, { deadline: e.target.value || null })
                        }
                        className="font-mono-num w-full rounded-[var(--radius-md)] px-2.5 py-2 text-xs outline-none"
                        style={{ background: 'var(--badge-bg)', color: 'var(--ink-primary)' }}
                      />
                    </div>
                  </div>
                  <div>
                    <label className="mb-1 block font-medium" style={{ color: 'var(--ink-muted)' }}>
                      上次停手位置 / 切入现场备忘
                    </label>
                    <textarea
                      value={activeProject.resumeNote}
                      onChange={(e) =>
                        void updateProject(activeProject.id, { resumeNote: e.target.value })
                      }
                      rows={2}
                      placeholder="写下上次停在哪里，下次切回本项目一秒进入状态…"
                      className="w-full rounded-[var(--radius-md)] px-3 py-2 text-xs leading-relaxed outline-none"
                      style={{ background: 'var(--badge-bg)', color: 'var(--ink-primary)' }}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-medium" style={{ color: 'var(--ink-muted)' }}>
                      项目说明
                    </label>
                    <textarea
                      value={activeProject.description}
                      onChange={(e) =>
                        void updateProject(activeProject.id, { description: e.target.value })
                      }
                      rows={2}
                      className="w-full rounded-[var(--radius-md)] px-3 py-2 text-xs leading-relaxed outline-none"
                      style={{ background: 'var(--badge-bg)', color: 'var(--ink-primary)' }}
                    />
                  </div>

                  <div
                    className="mt-4 flex items-center justify-between gap-3 rounded-[var(--radius-md)] px-3 py-2.5"
                    style={{ border: '1px solid var(--danger-soft)' }}
                  >
                    <span style={{ color: 'var(--ink-muted)' }}>删除项目后，关联任务保留为「无项目」</span>
                    <button
                      type="button"
                      onClick={() => void deleteProject(activeProject.id)}
                      className="flex shrink-0 items-center gap-1.5 rounded-[var(--radius-sm)] px-2.5 py-1 text-xs font-medium hover:bg-[var(--danger-soft)]"
                      style={{ color: 'var(--danger)' }}
                    >
                      <Trash2 size={13} />
                      删除项目
                    </button>
                  </div>
                </div>
              </div>

              {/* Local File/Folder Bindings + External Links */}
              <div className="flex flex-col gap-4">
                {/* Local Paths */}
                <div
                  className="sg-l2 pb-5"
                  style={{ borderBottom: '1px solid var(--hairline)' }}
                >
                  <div className="mb-3 flex items-center justify-between">
                    <h3 className="sg-section-title flex items-center gap-1.5">
                      <FolderOpen size={15} style={{ color: 'var(--ink-muted)' }} />
                      绑定的本地目录与文件
                    </h3>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => void handlePickNativePath(true)}
                        className="rounded-[var(--radius-sm)] px-2 py-1 text-xs font-medium hover:bg-[var(--bg-hover)]"
                        style={{ background: 'var(--badge-bg)', color: 'var(--ink-secondary)' }}
                      >
                        选目录
                      </button>
                      <button
                        type="button"
                        onClick={() => void handlePickNativePath(false)}
                        className="rounded-[var(--radius-sm)] px-2 py-1 text-xs font-medium hover:bg-[var(--bg-hover)]"
                        style={{ background: 'var(--badge-bg)', color: 'var(--ink-secondary)' }}
                      >
                        选文件
                      </button>
                    </div>
                  </div>

                  <div className="mb-3 flex flex-col gap-1.5">
                    {activeProject.localPaths.map((lp) => (
                      <div
                        key={lp.id}
                        className="flex items-center justify-between gap-2 rounded-[var(--radius-md)] px-3 py-2 text-xs"
                        style={{ background: 'var(--badge-bg)' }}
                      >
                        <button
                          type="button"
                          onClick={() => void handleOpenLocalPath(lp.path)}
                          className="min-w-0 flex-1 text-left hover:text-[var(--accent-ink)]"
                        >
                          <div className="font-semibold">{lp.label}</div>
                          <div className="font-mono-num truncate text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                            {lp.path}
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => void removeLocalResource(activeProject.id, lp.id)}
                          className="rounded p-1 hover:bg-[var(--danger-soft)]"
                          style={{ color: 'var(--danger)' }}
                          aria-label="解绑路径"
                        >
                          <X size={13} />
                        </button>
                      </div>
                    ))}
                  </div>

                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!pathValue.trim()) return;
                      void addLocalResource(activeProject.id, {
                        label: pathLabel || pathValue.split('/').pop() || '本地目录',
                        path: pathValue,
                        kind: pathKind,
                      });
                      setPathLabel('');
                      setPathValue('');
                    }}
                    className="grid grid-cols-1 gap-2 sm:grid-cols-[120px_minmax(0,1fr)_auto]"
                  >
                    <input
                      value={pathLabel}
                      onChange={(e) => setPathLabel(e.target.value)}
                      placeholder="名称（如代码仓）"
                      className="rounded-[var(--radius-sm)] px-2.5 py-1.5 text-xs outline-none"
                      style={{ background: 'var(--badge-bg)', color: 'var(--ink-primary)' }}
                    />
                    <input
                      value={pathValue}
                      onChange={(e) => setPathValue(e.target.value)}
                      placeholder="~/Projects/my-repo 或绝对路径"
                      className="font-mono-num rounded-[var(--radius-sm)] px-2.5 py-1.5 text-xs outline-none"
                      style={{ background: 'var(--badge-bg)', color: 'var(--ink-primary)' }}
                    />
                    <button
                      type="submit"
                      className="px-btn-primary rounded-[var(--radius-sm)] px-3 py-1.5 text-xs font-semibold text-[var(--on-accent)]"
                      style={{ background: 'var(--accent)' }}
                    >
                      绑定
                    </button>
                  </form>
                </div>

                {/* External Links */}
                <div
                  className="sg-l2 pb-5"
                  style={{ borderBottom: '1px solid var(--hairline)' }}
                >
                  <h3 className="sg-section-title mb-3 flex items-center gap-1.5">
                    <Link2 size={15} style={{ color: 'var(--ink-muted)' }} />
                    关联外部链接
                  </h3>

                  <div className="mb-3 flex flex-col gap-1.5">
                    {activeProject.links.map((lnk) => (
                      <div
                        key={lnk.id}
                        className="flex items-center justify-between gap-2 rounded-[var(--radius-md)] px-3 py-2 text-xs"
                        style={{ background: 'var(--badge-bg)' }}
                      >
                        <button
                          type="button"
                          onClick={() => void desktopBridge.openExternal(lnk.url)}
                          className="flex min-w-0 flex-1 items-center gap-2 text-left hover:text-[var(--accent-ink)]"
                        >
                          <span
                            className="shrink-0 rounded-[var(--radius-sm)] px-1.5 py-0.5 text-[11px] font-semibold"
                            style={{ background: 'var(--accent-soft)', color: 'var(--accent-ink)' }}
                          >
                            {LINK_KIND_LABEL[lnk.kind]}
                          </span>
                          <span className="truncate font-semibold">{lnk.label}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void removeProjectLink(activeProject.id, lnk.id)}
                          className="rounded p-1 hover:bg-[var(--danger-soft)]"
                          style={{ color: 'var(--danger)' }}
                          aria-label="删除链接"
                        >
                          <X size={13} />
                        </button>
                      </div>
                    ))}
                  </div>

                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!linkUrl.trim()) return;
                      void addProjectLink(activeProject.id, {
                        label: linkLabel || linkUrl,
                        url: linkUrl,
                        kind: linkKind,
                      });
                      setLinkLabel('');
                      setLinkUrl('');
                    }}
                    className="flex flex-col gap-2"
                  >
                    <div className="flex flex-wrap gap-1">
                      {(['repo', 'doc', 'paper', 'env', 'other'] as ProjectLink['kind'][]).map((k) => (
                        <button
                          key={k}
                          type="button"
                          onClick={() => setLinkKind(k)}
                          className="rounded-[var(--radius-sm)] px-2 py-0.5 text-[11px] font-medium"
                          style={{
                            background: linkKind === k ? 'var(--accent-soft)' : 'var(--badge-bg)',
                            color: linkKind === k ? 'var(--accent-ink)' : 'var(--ink-secondary)',
                          }}
                        >
                          {LINK_KIND_LABEL[k]}
                        </button>
                      ))}
                    </div>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-[120px_minmax(0,1fr)_auto]">
                      <input
                        value={linkLabel}
                        onChange={(e) => setLinkLabel(e.target.value)}
                        placeholder="链接名称"
                        className="rounded-[var(--radius-sm)] px-2.5 py-1.5 text-xs outline-none"
                        style={{ background: 'var(--badge-bg)', color: 'var(--ink-primary)' }}
                      />
                      <input
                        value={linkUrl}
                        onChange={(e) => setLinkUrl(e.target.value)}
                        placeholder="https://github.com/..."
                        className="font-mono-num rounded-[var(--radius-sm)] px-2.5 py-1.5 text-xs outline-none"
                        style={{ background: 'var(--badge-bg)', color: 'var(--ink-primary)' }}
                      />
                      <button
                        type="submit"
                        className="px-btn-primary rounded-[var(--radius-sm)] px-3 py-1.5 text-xs font-semibold text-[var(--on-accent)]"
                        style={{ background: 'var(--accent)' }}
                      >
                        添加
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {/* ==================== CENTERED CREATE PROJECT DIALOG ==================== */}
      <Dialog open={showCreateProject} onClose={() => setShowCreateProject(false)} size="md" ariaLabel="新建项目">
        <form onSubmit={(e) => void handleCreateProject(e)} className="flex flex-col">
          <div className="flex items-center justify-between px-6 pb-2 pt-5">
            <span className="font-mono-num text-xs font-medium" style={{ color: 'var(--ink-muted)' }}>
              NEW PROJECT
            </span>
            <button type="button" onClick={() => setShowCreateProject(false)} aria-label="关闭弹窗">
              <X size={16} />
            </button>
          </div>

          <div className="flex flex-col gap-4 px-6 pb-5 pt-1 text-xs">
            <div>
              <input
                required
                autoFocus
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="长期项目名称，如：多 Agent 协作论文、某企业 CRM 开发"
                className="w-full bg-transparent text-[18px] font-bold tracking-tight outline-none focus-visible:outline-none"
                style={{ color: 'var(--ink-primary)' }}
              />
              <input
                value={newStakeholder}
                onChange={(e) => setNewStakeholder(e.target.value)}
                placeholder="服务对象 / 投稿目标（可选），如：星辰制造企业 / NeurIPS 2026"
                className="mt-2 w-full rounded-[var(--radius-md)] px-3 py-2 text-xs outline-none"
                style={{ background: 'var(--badge-bg)', color: 'var(--ink-primary)' }}
              />
              <textarea
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
                rows={2}
                placeholder="项目目标与交付范围…"
                className="mt-2 w-full resize-none bg-transparent text-xs leading-relaxed outline-none focus-visible:outline-none"
                style={{ color: 'var(--ink-secondary)' }}
              />
            </div>

            <div className="flex flex-col gap-3 pt-3" style={{ borderTop: '1px solid var(--hairline)' }}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span style={{ color: 'var(--ink-muted)' }}>阶段模板</span>
                <div className="flex flex-wrap gap-1.5">
                  {TEMPLATE_OPTIONS.map((tpl) => (
                    <button
                      key={tpl.key}
                      type="button"
                      onClick={() => setNewTemplate(tpl.key)}
                      className="rounded-[var(--radius-sm)] px-2.5 py-1 font-medium"
                      style={{
                        background: newTemplate === tpl.key ? 'var(--accent-soft)' : 'var(--badge-bg)',
                        color: newTemplate === tpl.key ? 'var(--accent-ink)' : 'var(--ink-secondary)',
                      }}
                    >
                      {tpl.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <span style={{ color: 'var(--ink-muted)' }}>分类标签</span>
                <div className="flex flex-wrap gap-1.5">
                  {TAG_PRESETS.map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setNewTag(t)}
                      className="rounded-[var(--radius-sm)] px-2.5 py-1 font-medium"
                      style={{
                        background: newTag === t ? 'var(--accent-soft)' : 'var(--badge-bg)',
                        color: newTag === t ? 'var(--accent-ink)' : 'var(--ink-secondary)',
                      }}
                    >
                      #{t}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block" style={{ color: 'var(--ink-muted)' }}>起始日期</label>
                  <input
                    type="date"
                    value={newStart}
                    onChange={(e) => setNewStart(e.target.value)}
                    className="font-mono-num w-full rounded-[var(--radius-sm)] px-2.5 py-1.5 text-xs outline-none"
                    style={{ background: 'var(--badge-bg)', color: 'var(--ink-primary)' }}
                  />
                </div>
                <div>
                  <label className="mb-1 block" style={{ color: 'var(--ink-muted)' }}>截止日期</label>
                  <input
                    type="date"
                    value={newDeadline}
                    onChange={(e) => setNewDeadline(e.target.value)}
                    className="font-mono-num w-full rounded-[var(--radius-sm)] px-2.5 py-1.5 text-xs outline-none"
                    style={{ background: 'var(--badge-bg)', color: 'var(--ink-primary)' }}
                  />
                </div>
              </div>

              <div className="flex items-center justify-between">
                <span style={{ color: 'var(--ink-muted)' }}>轨道色</span>
                <div className="flex gap-2">
                  {COLOR_PRESETS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setNewColor(c)}
                      className="h-5 w-5 rounded-[var(--radius-sm)]"
                      style={{
                        background: c,
                        boxShadow: newColor === c ? '0 0 0 2px var(--bg-surface), 0 0 0 4px var(--accent)' : 'none',
                      }}
                    />
                  ))}
                </div>
              </div>
            </div>
          </div>

          <div
            className="flex justify-end gap-2 px-6 py-3.5"
            style={{ borderTop: '1px solid var(--hairline)', background: 'var(--bg-elevated)' }}
          >
            <button type="button" onClick={() => setShowCreateProject(false)} className="rounded-[var(--radius-sm)] px-3.5 py-1.5 text-xs">
              取消
            </button>
            <button
              type="submit"
              className="px-btn-primary rounded-[var(--radius-sm)] px-4 py-1.5 text-xs font-semibold text-[var(--on-accent)]"
              style={{ background: 'var(--accent)' }}
            >
              创建项目
            </button>
          </div>
        </form>
      </Dialog>

      {/* ==================== CENTERED ADD MILESTONE DIALOG ==================== */}
      <Dialog open={showAddMilestone} onClose={() => setShowAddMilestone(false)} size="sm" ariaLabel="新增阶段">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!activeProject || !msTitle.trim()) return;
            void addMilestone(activeProject.id, msTitle, msEnd, msStart);
            setMsTitle('');
            setShowAddMilestone(false);
          }}
          className="flex flex-col"
        >
          <div className="flex items-center justify-between px-6 pb-2 pt-5">
            <span className="font-mono-num text-xs font-medium" style={{ color: 'var(--ink-muted)' }}>
              NEW MILESTONE
            </span>
            <button type="button" onClick={() => setShowAddMilestone(false)} aria-label="关闭弹窗">
              <X size={16} />
            </button>
          </div>
          <div className="flex flex-col gap-3 px-6 pb-5 pt-1 text-xs">
            <input
              required
              autoFocus
              value={msTitle}
              onChange={(e) => setMsTitle(e.target.value)}
              placeholder="阶段名称，如：阶段四：客户上线培训与交付收口"
              className="w-full rounded-[var(--radius-md)] px-3 py-2 text-sm font-semibold outline-none"
              style={{ background: 'var(--badge-bg)', color: 'var(--ink-primary)' }}
            />
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block" style={{ color: 'var(--ink-muted)' }}>阶段开始</label>
                <input
                  type="date"
                  value={msStart}
                  onChange={(e) => setMsStart(e.target.value)}
                  className="font-mono-num w-full rounded-[var(--radius-sm)] px-2.5 py-1.5 outline-none"
                  style={{ background: 'var(--badge-bg)', color: 'var(--ink-primary)' }}
                />
              </div>
              <div>
                <label className="mb-1 block" style={{ color: 'var(--ink-muted)' }}>阶段截止</label>
                <input
                  type="date"
                  value={msEnd}
                  onChange={(e) => setMsEnd(e.target.value)}
                  className="font-mono-num w-full rounded-[var(--radius-sm)] px-2.5 py-1.5 outline-none"
                  style={{ background: 'var(--badge-bg)', color: 'var(--ink-primary)' }}
                />
              </div>
            </div>
          </div>
          <div
            className="flex justify-end gap-2 px-6 py-3.5"
            style={{ borderTop: '1px solid var(--hairline)', background: 'var(--bg-elevated)' }}
          >
            <button type="button" onClick={() => setShowAddMilestone(false)} className="rounded-[var(--radius-sm)] px-3 py-1.5 text-xs">
              取消
            </button>
            <button
              type="submit"
              className="px-btn-primary rounded-[var(--radius-sm)] px-4 py-1.5 text-xs font-semibold text-[var(--on-accent)]"
              style={{ background: 'var(--accent)' }}
            >
              添加阶段
            </button>
          </div>
        </form>
      </Dialog>

      {/* ==================== CENTERED ADD DELIVERABLE DIALOG ==================== */}
      <Dialog open={showAddDeliverable} onClose={() => setShowAddDeliverable(false)} size="sm" ariaLabel="新增交付物">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!activeProject || !delTitle.trim()) return;
            void addDeliverable(activeProject.id, {
              title: delTitle,
              milestoneId: delMsId || null,
              targetDate: delTargetDate || null,
              localPath: delLocalPath,
              linkUrl: delLinkUrl,
              status: 'not_started',
            });
            setDelTitle('');
            setDelLocalPath('');
            setDelLinkUrl('');
            setShowAddDeliverable(false);
          }}
          className="flex flex-col"
        >
          <div className="flex items-center justify-between px-6 pb-2 pt-5">
            <span className="font-mono-num text-xs font-medium" style={{ color: 'var(--ink-muted)' }}>
              NEW DELIVERABLE
            </span>
            <button type="button" onClick={() => setShowAddDeliverable(false)} aria-label="关闭弹窗">
              <X size={16} />
            </button>
          </div>
          <div className="flex flex-col gap-3 px-6 pb-5 pt-1 text-xs">
            <input
              required
              autoFocus
              value={delTitle}
              onChange={(e) => setDelTitle(e.target.value)}
              placeholder="交付物名称，如：消融对比主表 / CRM 权限接口包"
              className="w-full rounded-[var(--radius-md)] px-3 py-2 text-sm font-semibold outline-none"
              style={{ background: 'var(--badge-bg)', color: 'var(--ink-primary)' }}
            />
            {activeProject && activeProject.milestones.length > 0 && (
              <div>
                <label className="mb-1 block" style={{ color: 'var(--ink-muted)' }}>归属阶段</label>
                <div className="flex flex-wrap gap-1.5">
                  {activeProject.milestones.map((m, idx) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setDelMsId(m.id)}
                      className="rounded-[var(--radius-sm)] px-2 py-1 font-medium"
                      style={{
                        background: delMsId === m.id ? 'var(--accent-soft)' : 'var(--badge-bg)',
                        color: delMsId === m.id ? 'var(--accent-ink)' : 'var(--ink-secondary)',
                      }}
                    >
                      {phaseCode(idx)} · {phaseName(m.title)}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <div>
              <label className="mb-1 block" style={{ color: 'var(--ink-muted)' }}>预计交付日期</label>
              <input
                type="date"
                value={delTargetDate}
                onChange={(e) => setDelTargetDate(e.target.value)}
                className="font-mono-num w-full rounded-[var(--radius-sm)] px-2.5 py-1.5 outline-none"
                style={{ background: 'var(--badge-bg)', color: 'var(--ink-primary)' }}
              />
            </div>
            <div>
              <label className="mb-1 block" style={{ color: 'var(--ink-muted)' }}>绑定本地文件/目录（可选）</label>
              <input
                value={delLocalPath}
                onChange={(e) => setDelLocalPath(e.target.value)}
                placeholder="~/Projects/.../report.pdf"
                className="font-mono-num w-full rounded-[var(--radius-sm)] px-2.5 py-1.5 outline-none"
                style={{ background: 'var(--badge-bg)', color: 'var(--ink-primary)' }}
              />
            </div>
            <div>
              <label className="mb-1 block" style={{ color: 'var(--ink-muted)' }}>关联外部链接（可选）</label>
              <input
                value={delLinkUrl}
                onChange={(e) => setDelLinkUrl(e.target.value)}
                placeholder="https://..."
                className="font-mono-num w-full rounded-[var(--radius-sm)] px-2.5 py-1.5 outline-none"
                style={{ background: 'var(--badge-bg)', color: 'var(--ink-primary)' }}
              />
            </div>
          </div>
          <div
            className="flex justify-end gap-2 px-6 py-3.5"
            style={{ borderTop: '1px solid var(--hairline)', background: 'var(--bg-elevated)' }}
          >
            <button type="button" onClick={() => setShowAddDeliverable(false)} className="rounded-[var(--radius-sm)] px-3 py-1.5 text-xs">
              取消
            </button>
            <button
              type="submit"
              className="px-btn-primary rounded-[var(--radius-sm)] px-4 py-1.5 text-xs font-semibold text-[var(--on-accent)]"
              style={{ background: 'var(--accent)' }}
            >
              创建交付物
            </button>
          </div>
        </form>
      </Dialog>
    </motion.div>
  );
}
