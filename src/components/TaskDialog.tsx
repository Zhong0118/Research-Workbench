import { useEffect, useRef, useState } from 'react';
import {
  X,
  Folder,
  Flag,
  PackageCheck,
  Calendar,
  Clock,
  Repeat,
  Star,
  Plus,
  Check,
  Trash2,
  Columns3,
  ChevronDown,
} from 'lucide-react';
import {
  TASK_BOARD_LABEL,
  type RecurrenceRule,
  type Subtask,
  type TaskBoardStatus,
  type TaskPriority,
} from '../domain/types';
import { useSandglassStore, uid } from '../store/useSandglassStore';
import { shiftIso, todayIso } from '../utils/date';
import { Dialog } from './Dialog';

const BOARD_STATUSES: TaskBoardStatus[] = ['todo', 'doing', 'review', 'done'];
const PRIORITIES: Array<{ key: TaskPriority; label: string; dot: string }> = [
  { key: 'high', label: '高优先级', dot: 'var(--danger)' },
  { key: 'medium', label: '普通', dot: 'var(--accent)' },
  { key: 'low', label: '低优先级', dot: 'var(--ink-muted)' },
];
const RECURRENCES: Array<{ key: RecurrenceRule; label: string }> = [
  { key: 'none', label: '不重复' },
  { key: 'daily', label: '每天' },
  { key: 'weekly', label: '每周' },
  { key: 'monthly', label: '每月' },
];
const ESTIMATE_PRESETS = [15, 30, 45, 60, 90];

export function TaskDialog() {
  const {
    taskDialog,
    closeTaskDialog,
    tasks,
    projects,
    addTask,
    updateTask,
    deleteTask,
    showToast,
  } = useSandglassStore();

  const editingTask = taskDialog.taskId
    ? tasks.find((t) => t.id === taskDialog.taskId) ?? null
    : null;

  const titleInputRef = useRef<HTMLInputElement>(null);

  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [projectId, setProjectId] = useState<string | null>(null);
  const [milestoneId, setMilestoneId] = useState<string | null>(null);
  const [deliverableId, setDeliverableId] = useState<string | null>(null);
  const [boardStatus, setBoardStatus] = useState<TaskBoardStatus>('doing');
  const [priority, setPriority] = useState<TaskPriority>('medium');
  const [dueDate, setDueDate] = useState<string>(todayIso());
  const [scheduledDate, setScheduledDate] = useState<string>('');
  const [scheduledStart, setScheduledStart] = useState<string>('');
  const [scheduledEnd, setScheduledEnd] = useState<string>('');
  const [estimatedMinutes, setEstimatedMinutes] = useState<number>(45);
  const [recurrence, setRecurrence] = useState<RecurrenceRule>('none');
  const [isFocus, setIsFocus] = useState<boolean>(true);
  const [subtasks, setSubtasks] = useState<Subtask[]>([]);
  const [newSubText, setNewSubText] = useState('');
  const [showMore, setShowMore] = useState(false);
  const [activePopover, setActivePopover] = useState<'project' | 'milestone' | 'deliverable' | 'schedule' | null>(null);

  useEffect(() => {
    if (!taskDialog.open) return;
    setActivePopover(null);
    setNewSubText('');

    if (editingTask) {
      setTitle(editingTask.title);
      setNotes(editingTask.notes);
      setProjectId(editingTask.projectId);
      setMilestoneId(editingTask.milestoneId);
      setDeliverableId(editingTask.deliverableId);
      setBoardStatus(editingTask.boardStatus);
      setPriority(editingTask.priority);
      setDueDate(editingTask.dueDate ?? '');
      setScheduledDate(editingTask.scheduledDate ?? '');
      setScheduledStart(editingTask.scheduledStart ?? '');
      setScheduledEnd(editingTask.scheduledEnd ?? '');
      setEstimatedMinutes(editingTask.estimatedMinutes);
      setRecurrence(editingTask.recurrence);
      setIsFocus(editingTask.isFocus);
      setSubtasks(editingTask.subtasks);
    } else {
      const today = todayIso();
      const defProjId = taskDialog.defaultProjectId ?? projects[0]?.id ?? null;
      const defProj = defProjId ? projects.find((p) => p.id === defProjId) : null;
      const defMsId =
        taskDialog.defaultMilestoneId ?? defProj?.milestones.find((m) => !m.done)?.id ?? null;
      setTitle('');
      setNotes('');
      setProjectId(defProjId);
      setMilestoneId(defMsId);
      setDeliverableId(taskDialog.defaultDeliverableId ?? null);
      setBoardStatus('todo');
      setPriority('medium');
      setDueDate(taskDialog.defaultScheduledDate ?? today);
      setScheduledDate(taskDialog.defaultScheduledDate ?? '');
      setScheduledStart(taskDialog.defaultScheduledDate ? '14:00' : '');
      setScheduledEnd(taskDialog.defaultScheduledDate ? '15:00' : '');
      setEstimatedMinutes(45);
      setRecurrence('none');
      setIsFocus(true);
      setSubtasks([]);
    }

    const timer = window.setTimeout(() => titleInputRef.current?.focus(), 40);
    return () => window.clearTimeout(timer);
  }, [
    editingTask,
    projects,
    taskDialog.defaultDeliverableId,
    taskDialog.defaultMilestoneId,
    taskDialog.defaultProjectId,
    taskDialog.defaultScheduledDate,
    taskDialog.open,
  ]);

  const selectedProject = projectId ? projects.find((p) => p.id === projectId) ?? null : null;
  const selectedMilestone =
    selectedProject && milestoneId
      ? selectedProject.milestones.find((m) => m.id === milestoneId) ?? null
      : null;
  const selectedDeliverable =
    selectedProject && deliverableId
      ? selectedProject.deliverables.find((d) => d.id === deliverableId) ?? null
      : null;

  const handleSave = async () => {
    const trimmed = title.trim();
    if (!trimmed) {
      titleInputRef.current?.focus();
      return;
    }

    const cleanScheduledDate = scheduledDate || null;
    const cleanStart = cleanScheduledDate && scheduledStart ? scheduledStart : null;
    const cleanEnd = cleanStart && scheduledEnd ? scheduledEnd : null;
    if (cleanStart && cleanEnd && cleanEnd <= cleanStart) {
      showToast('结束时间需要晚于开始时间');
      return;
    }

    if (editingTask) {
      await updateTask(editingTask.id, {
        title: trimmed,
        notes,
        projectId,
        milestoneId: selectedProject ? milestoneId : null,
        deliverableId: selectedProject ? deliverableId : null,
        boardStatus,
        priority,
        dueDate: dueDate || null,
        scheduledDate: cleanScheduledDate,
        scheduledStart: cleanStart,
        scheduledEnd: cleanEnd,
        estimatedMinutes,
        recurrence,
        isFocus,
        subtasks,
      });
      showToast('已更新任务');
    } else {
      await addTask({
        title: trimmed,
        notes,
        projectId,
        milestoneId: selectedProject ? milestoneId : null,
        deliverableId: selectedProject ? deliverableId : null,
        boardStatus,
        priority,
        dueDate: dueDate || null,
        scheduledDate: cleanScheduledDate,
        scheduledStart: cleanStart,
        scheduledEnd: cleanEnd,
        estimatedMinutes,
        recurrence,
        isFocus,
        subtasks,
      });
      showToast('已创建任务');
    }
    closeTaskDialog();
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      void handleSave();
    }
  };

  const handleAddSubtask = () => {
    const val = newSubText.trim();
    if (!val) return;
    setSubtasks((prev) => [...prev, { id: uid('sub'), title: val, done: false }]);
    setNewSubText('');
  };

  const today = todayIso();
  const tomorrow = shiftIso(today, 1);
  const nextWeek = shiftIso(today, 7);

  return (
    <Dialog
      open={taskDialog.open}
      onClose={closeTaskDialog}
      size="md"
      ariaLabel={editingTask ? '编辑任务' : '新建任务'}
    >
      <div onKeyDown={handleKeyDown} className="flex max-h-[86vh] flex-col">
        {/* Header Bar */}
        <div className="flex items-center justify-between px-6 pb-2 pt-5">
          <div className="flex items-center gap-2">
            <span className="font-mono-num text-xs font-medium" style={{ color: 'var(--ink-muted)' }}>
              {editingTask ? '编辑任务' : '新建任务'}
            </span>
            {editingTask && editingTask.deferCount >= 3 && (
              <span
                className="font-mono-num rounded-[var(--radius-sm)] px-2 py-0.5 text-[11px] font-semibold"
                style={{ background: 'var(--warning-soft)', color: 'var(--warning)' }}
              >
                顺延 {editingTask.deferCount} 次
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={closeTaskDialog}
            aria-label="关闭弹窗"
            className="flex h-7 w-7 items-center justify-center rounded-[var(--radius-sm)] transition-colors hover:bg-[var(--bg-hover)]"
            style={{ color: 'var(--ink-muted)' }}
          >
            <X size={16} />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-6 pb-5 pt-1">
          <input
            ref={titleInputRef}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="具体执行任务名称（如：跑完 4-step 消融实验 / 完成 RBAC 单测）"
            className="sg-display w-full bg-transparent text-[19px] tracking-tight outline-none focus-visible:outline-none"
            style={{ color: 'var(--ink-primary)' }}
          />

          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={2}
            placeholder="补充参数设置、接口约束或验收备注…"
            className="mt-2.5 w-full resize-none bg-transparent text-[13.5px] leading-relaxed outline-none focus-visible:outline-none"
            style={{ color: 'var(--ink-secondary)' }}
          />

          {/* Hierarchy Binding Pill Bar: Project -> Milestone -> Deliverable -> Today Focus */}
          <div className="mt-4 flex flex-wrap items-center gap-2">
            {/* Project Picker */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setActivePopover(activePopover === 'project' ? null : 'project')}
                className="flex h-8 items-center gap-1.5 rounded-[var(--radius-sm)] px-2.5 text-xs font-medium transition-colors hover:bg-[var(--bg-hover)]"
                style={{
                  background: selectedProject ? 'var(--accent-soft)' : 'var(--bg-window)',
                  color: selectedProject ? 'var(--accent-ink)' : 'var(--ink-secondary)',
                }}
              >
                {selectedProject ? (
                  <span className="h-2 w-2 rounded-[var(--radius-dot)]" style={{ background: selectedProject.color }} />
                ) : (
                  <Folder size={13} />
                )}
                <span className="max-w-[160px] truncate">
                  {selectedProject ? selectedProject.title : '所属项目'}
                </span>
              </button>

              {activePopover === 'project' && (
                <div
                  className="absolute left-0 top-9 z-30 w-64 rounded-[var(--radius-lg)] p-1.5"
                  style={{
                    background: 'var(--bg-surface)',
                    border: '1px solid var(--hairline-strong)',
                    boxShadow: 'var(--shadow-float)',
                  }}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setProjectId(null);
                      setMilestoneId(null);
                      setDeliverableId(null);
                      setActivePopover(null);
                    }}
                    className="flex w-full items-center gap-2 rounded-[var(--radius-sm)] px-2.5 py-2 text-left text-xs hover:bg-[var(--bg-hover)]"
                    style={{ color: 'var(--ink-secondary)' }}
                  >
                    不归属项目
                  </button>
                  {projects.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        setProjectId(p.id);
                        setMilestoneId(p.milestones.find((m) => !m.done)?.id ?? null);
                        setDeliverableId(null);
                        setActivePopover(null);
                      }}
                      className="flex w-full items-center gap-2 rounded-[var(--radius-sm)] px-2.5 py-2 text-left text-xs font-medium hover:bg-[var(--bg-hover)]"
                      style={{ color: 'var(--ink-primary)' }}
                    >
                      <span className="h-2 w-2 shrink-0 rounded-[var(--radius-dot)]" style={{ background: p.color }} />
                      <span className="truncate">{p.title}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Milestone Picker (when project selected) */}
            {selectedProject && (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setActivePopover(activePopover === 'milestone' ? null : 'milestone')}
                  className="flex h-8 items-center gap-1.5 rounded-[var(--radius-sm)] px-2.5 text-xs font-medium transition-colors hover:bg-[var(--bg-hover)]"
                  style={{
                    background: selectedMilestone ? 'var(--accent-soft)' : 'var(--bg-window)',
                    color: selectedMilestone ? 'var(--accent-ink)' : 'var(--ink-secondary)',
                  }}
                >
                  <Flag size={12} />
                  <span className="max-w-[150px] truncate">
                    {selectedMilestone ? selectedMilestone.title : '所属阶段'}
                  </span>
                </button>

                {activePopover === 'milestone' && (
                  <div
                    className="absolute left-0 top-9 z-30 w-64 rounded-[var(--radius-lg)] p-1.5"
                    style={{
                      background: 'var(--bg-surface)',
                      border: '1px solid var(--hairline-strong)',
                      boxShadow: 'var(--shadow-float)',
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setMilestoneId(null);
                        setActivePopover(null);
                      }}
                      className="flex w-full items-center rounded-[var(--radius-sm)] px-2.5 py-2 text-left text-xs hover:bg-[var(--bg-hover)]"
                      style={{ color: 'var(--ink-secondary)' }}
                    >
                      不限定阶段
                    </button>
                    {selectedProject.milestones.map((ms) => (
                      <button
                        key={ms.id}
                        type="button"
                        onClick={() => {
                          setMilestoneId(ms.id);
                          setActivePopover(null);
                        }}
                        className="flex w-full items-center justify-between gap-2 rounded-[var(--radius-sm)] px-2.5 py-2 text-left text-xs font-medium hover:bg-[var(--bg-hover)]"
                      >
                        <span className="truncate">{ms.title}</span>
                        <span className="font-mono-num shrink-0 text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                          {ms.date.slice(5)}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Deliverable Picker (when project has deliverables) */}
            {selectedProject && selectedProject.deliverables.length > 0 && (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setActivePopover(activePopover === 'deliverable' ? null : 'deliverable')}
                  className="flex h-8 items-center gap-1.5 rounded-[var(--radius-sm)] px-2.5 text-xs font-medium transition-colors hover:bg-[var(--bg-hover)]"
                  style={{
                    background: selectedDeliverable ? 'var(--accent-soft)' : 'var(--bg-window)',
                    color: selectedDeliverable ? 'var(--accent-ink)' : 'var(--ink-secondary)',
                  }}
                >
                  <PackageCheck size={12} />
                  <span className="max-w-[140px] truncate">
                    {selectedDeliverable ? selectedDeliverable.title : '支撑交付物'}
                  </span>
                </button>

                {activePopover === 'deliverable' && (
                  <div
                    className="absolute left-0 top-9 z-30 w-64 rounded-[var(--radius-lg)] p-1.5"
                    style={{
                      background: 'var(--bg-surface)',
                      border: '1px solid var(--hairline-strong)',
                      boxShadow: 'var(--shadow-float)',
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setDeliverableId(null);
                        setActivePopover(null);
                      }}
                      className="flex w-full items-center rounded-[var(--radius-sm)] px-2.5 py-2 text-left text-xs hover:bg-[var(--bg-hover)]"
                      style={{ color: 'var(--ink-secondary)' }}
                    >
                      不关联交付物
                    </button>
                    {selectedProject.deliverables.map((del) => (
                      <button
                        key={del.id}
                        type="button"
                        onClick={() => {
                          setDeliverableId(del.id);
                          setActivePopover(null);
                        }}
                        className="flex w-full items-center gap-2 rounded-[var(--radius-sm)] px-2.5 py-2 text-left text-xs font-medium hover:bg-[var(--bg-hover)]"
                      >
                        <span className="truncate">{del.title}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Today Focus Toggle */}
            <button
              type="button"
              onClick={() => setIsFocus((v) => !v)}
              className="flex h-8 items-center gap-1.5 rounded-[var(--radius-sm)] px-2.5 text-xs font-medium transition-colors"
              style={{
                background: isFocus ? 'var(--accent-soft)' : 'var(--bg-window)',
                color: isFocus ? 'var(--accent-ink)' : 'var(--ink-secondary)',
              }}
            >
              <Star size={12} fill={isFocus ? 'currentColor' : 'none'} />
              <span>{isFocus ? '今日主推' : '常规队列'}</span>
            </button>

            {/* Optional Time Slot */}
            <button
              type="button"
              onClick={() => setActivePopover(activePopover === 'schedule' ? null : 'schedule')}
              className="font-mono-num flex h-8 items-center gap-1.5 rounded-[var(--radius-sm)] px-2.5 text-xs font-medium transition-colors"
              style={{
                background: scheduledDate ? 'var(--accent-soft)' : 'var(--bg-window)',
                color: scheduledDate ? 'var(--accent-ink)' : 'var(--ink-secondary)',
              }}
            >
              <Clock size={12} />
              <span>
                {scheduledDate
                  ? `${scheduledDate.slice(5)}${scheduledStart ? ` ${scheduledStart}` : ''}`
                  : '预约时段'}
              </span>
            </button>
          </div>

          {/* Inline Schedule Panel */}
          {activePopover === 'schedule' && (
            <div
              className="mt-3 grid grid-cols-1 gap-2.5 rounded-[var(--radius-md)] p-3 text-xs sm:grid-cols-3"
              style={{ background: 'var(--bg-window)', border: '1px solid var(--hairline)' }}
            >
              <div>
                <label className="mb-1 block font-medium" style={{ color: 'var(--ink-muted)' }}>
                  排期日期
                </label>
                <input
                  type="date"
                  value={scheduledDate}
                  onChange={(e) => setScheduledDate(e.target.value)}
                  className="font-mono-num w-full rounded-[var(--radius-sm)] px-2 py-1 text-xs outline-none"
                  style={{ background: 'var(--bg-surface)', color: 'var(--ink-primary)' }}
                />
              </div>
              <div>
                <label className="mb-1 block font-medium" style={{ color: 'var(--ink-muted)' }}>
                  开始时间
                </label>
                <input
                  type="time"
                  value={scheduledStart}
                  onChange={(e) => {
                    setScheduledStart(e.target.value);
                    if (!scheduledDate) setScheduledDate(today);
                  }}
                  className="font-mono-num w-full rounded-[var(--radius-sm)] px-2 py-1 text-xs outline-none"
                  style={{ background: 'var(--bg-surface)', color: 'var(--ink-primary)' }}
                />
              </div>
              <div>
                <label className="mb-1 block font-medium" style={{ color: 'var(--ink-muted)' }}>
                  结束时间
                </label>
                <input
                  type="time"
                  value={scheduledEnd}
                  onChange={(e) => setScheduledEnd(e.target.value)}
                  className="font-mono-num w-full rounded-[var(--radius-sm)] px-2 py-1 text-xs outline-none"
                  style={{ background: 'var(--bg-surface)', color: 'var(--ink-primary)' }}
                />
              </div>
            </div>
          )}

          {/* Structured Properties */}
          <div
            className="mt-5 flex flex-col gap-3 pt-4 text-xs"
            style={{ borderTop: '1px solid var(--hairline)' }}
          >
            {/* Due Date */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 font-medium" style={{ color: 'var(--ink-muted)' }}>
                <Calendar size={13} />
                截止日期
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { label: '今天', val: today },
                  { label: '明天', val: tomorrow },
                  { label: '一周后', val: nextWeek },
                  { label: '无截止', val: '' },
                ].map((opt) => (
                  <button
                    key={opt.label}
                    type="button"
                    onClick={() => setDueDate(opt.val)}
                    className="rounded-[var(--radius-sm)] px-2 py-1 font-medium transition-colors"
                    style={{
                      background: dueDate === opt.val ? 'var(--accent-soft)' : 'var(--bg-window)',
                      color: dueDate === opt.val ? 'var(--accent-ink)' : 'var(--ink-secondary)',
                    }}
                  >
                    {opt.label}
                  </button>
                ))}
                <input
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  aria-label="自定义截止日期"
                  className="font-mono-num rounded-[var(--radius-sm)] px-2 py-1 text-xs outline-none"
                  style={{ background: 'var(--bg-window)', color: 'var(--ink-primary)' }}
                />
              </div>
            </div>

            {/* Priority & Estimate */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 font-medium" style={{ color: 'var(--ink-muted)' }}>
                <Flag size={13} />
                优先级
              </span>
              <div className="flex gap-1.5">
                {PRIORITIES.map((p) => (
                  <button
                    key={p.key}
                    type="button"
                    onClick={() => setPriority(p.key)}
                    className="flex items-center gap-1.5 rounded-[var(--radius-sm)] px-2.5 py-1 font-medium transition-colors"
                    style={{
                      background: priority === p.key ? 'var(--accent-soft)' : 'var(--bg-window)',
                      color: priority === p.key ? 'var(--accent-ink)' : 'var(--ink-secondary)',
                    }}
                  >
                    <span className="h-1.5 w-1.5 rounded-[var(--radius-dot)]" style={{ background: p.dot }} />
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            {/* 低频属性：默认收起，只显示摘要 */}
            <button
              type="button"
              onClick={() => setShowMore((v) => !v)}
              aria-expanded={showMore}
              className="flex items-center justify-between gap-2 py-0.5 text-left"
              style={{ color: 'var(--ink-muted)' }}
            >
              <span className="flex items-center gap-1.5 font-medium">
                <ChevronDown size={13} className={`transition-transform ${showMore ? '' : '-rotate-90'}`} />
                更多属性
              </span>
              {!showMore && (
                <span className="font-mono-num truncate text-[11px]">
                  {TASK_BOARD_LABEL[boardStatus]} · 预估 {estimatedMinutes}m · {RECURRENCES.find((x) => x.key === recurrence)?.label}
                </span>
              )}
            </button>
            {showMore && (
              <>
            {/* Board Column Status */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 font-medium" style={{ color: 'var(--ink-muted)' }}>
                <Columns3 size={13} />
                看板状态
              </span>
              <div className="flex gap-1.5">
                {BOARD_STATUSES.map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setBoardStatus(st)}
                    className="rounded-[var(--radius-sm)] px-2.5 py-1 font-medium transition-colors"
                    style={{
                      background: boardStatus === st ? 'var(--accent-soft)' : 'var(--bg-window)',
                      color: boardStatus === st ? 'var(--accent-ink)' : 'var(--ink-secondary)',
                    }}
                  >
                    {TASK_BOARD_LABEL[st]}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 font-medium" style={{ color: 'var(--ink-muted)' }}>
                <Clock size={13} />
                预估耗时
              </span>
              <div className="font-mono-num flex gap-1.5">
                {ESTIMATE_PRESETS.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setEstimatedMinutes(m)}
                    className="rounded-[var(--radius-sm)] px-2.5 py-1 font-medium transition-colors"
                    style={{
                      background: estimatedMinutes === m ? 'var(--accent-soft)' : 'var(--bg-window)',
                      color: estimatedMinutes === m ? 'var(--accent-ink)' : 'var(--ink-secondary)',
                    }}
                  >
                    {m}m
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 font-medium" style={{ color: 'var(--ink-muted)' }}>
                <Repeat size={13} />
                重复频率
              </span>
              <div className="flex gap-1.5">
                {RECURRENCES.map((r) => (
                  <button
                    key={r.key}
                    type="button"
                    onClick={() => setRecurrence(r.key)}
                    className="rounded-[var(--radius-sm)] px-2.5 py-1 font-medium transition-colors"
                    style={{
                      background: recurrence === r.key ? 'var(--accent-soft)' : 'var(--bg-window)',
                      color: recurrence === r.key ? 'var(--accent-ink)' : 'var(--ink-secondary)',
                    }}
                  >
                    {r.label}
                  </button>
                ))}
              </div>
            </div>
              </>
            )}
          </div>

          {/* Subtasks */}
          <div className="mt-5 pt-4" style={{ borderTop: '1px solid var(--hairline)' }}>
            <div className="mb-2 flex items-center justify-between text-xs">
              <span className="font-semibold" style={{ color: 'var(--ink-secondary)' }}>
                子步骤
              </span>
              <span className="font-mono-num" style={{ color: 'var(--ink-muted)' }}>
                {subtasks.filter((s) => s.done).length}/{subtasks.length}
              </span>
            </div>

            <div className="flex flex-col gap-1.5">
              {subtasks.map((st) => (
                <div
                  key={st.id}
                  className="group flex items-center gap-2 rounded-[var(--radius-sm)] px-2 py-1.5 hover:bg-[var(--bg-hover)]"
                >
                  <button
                    type="button"
                    onClick={() =>
                      setSubtasks((prev) =>
                        prev.map((item) =>
                          item.id === st.id ? { ...item, done: !item.done } : item,
                        ),
                      )
                    }
                    className="flex h-4 w-4 shrink-0 items-center justify-center rounded-[var(--radius-sm)] border"
                    style={{
                      borderColor: st.done ? 'var(--accent)' : 'var(--hairline-strong)',
                      background: st.done ? 'var(--accent)' : 'transparent',
                      color: 'var(--on-accent)',
                    }}
                  >
                    {st.done && <Check size={10} strokeWidth={3} />}
                  </button>
                  <span
                    className={`flex-1 text-xs ${st.done ? 'line-through opacity-60' : ''}`}
                    style={{ color: 'var(--ink-primary)' }}
                  >
                    {st.title}
                  </span>
                  <button
                    type="button"
                    onClick={() => setSubtasks((prev) => prev.filter((item) => item.id !== st.id))}
                    className="rounded p-1 opacity-0 transition-opacity hover:bg-[var(--danger-soft)] group-hover:opacity-100"
                    style={{ color: 'var(--danger)' }}
                    aria-label="移除子步骤"
                  >
                    <X size={12} />
                  </button>
                </div>
              ))}

              <div className="mt-1 flex items-center gap-2">
                <input
                  value={newSubText}
                  onChange={(e) => setNewSubText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddSubtask();
                    }
                  }}
                  placeholder="添加可执行子步骤，回车添加…"
                  className="flex-1 rounded-[var(--radius-sm)] px-3 py-1.5 text-xs outline-none"
                  style={{ background: 'var(--bg-window)', color: 'var(--ink-primary)' }}
                />
                <button
                  type="button"
                  onClick={handleAddSubtask}
                  className="px-btn flex h-7 items-center gap-1 rounded-[var(--radius-sm)] px-2.5 text-xs font-medium"
                  style={{ background: 'var(--bg-surface)', color: 'var(--ink-secondary)' }}
                >
                  <Plus size={12} />
                  添加
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div
          className="flex items-center justify-between px-6 py-3.5"
          style={{ borderTop: '1px solid var(--hairline)', background: 'var(--bg-elevated)' }}
        >
          <div>
            {editingTask && (
              <button
                type="button"
                onClick={async () => {
                  if (await deleteTask(editingTask.id)) {
                    showToast('已删除任务');
                    closeTaskDialog();
                  }
                }}
                className="flex items-center gap-1.5 rounded-[var(--radius-sm)] px-2.5 py-1.5 text-xs font-medium hover:bg-[var(--danger-soft)]"
                style={{ color: 'var(--danger)' }}
              >
                <Trash2 size={13} />
                删除任务
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <span className="font-mono-num hidden text-[11px] sm:inline" style={{ color: 'var(--ink-muted)' }}>
              ⌘↵ 保存
            </span>
            <button
              type="button"
              onClick={closeTaskDialog}
              className="rounded-[var(--radius-sm)] px-3.5 py-1.5 text-xs font-medium hover:bg-[var(--bg-hover)]"
              style={{ color: 'var(--ink-secondary)' }}
            >
              取消
            </button>
            <button
              type="button"
              onClick={() => void handleSave()}
              className="px-btn-primary rounded-[var(--radius-btn)] px-4 py-1.5 text-xs font-semibold"
              style={{ background: 'var(--accent)' }}
            >
              {editingTask ? '保存修改' : '创建任务'}
            </button>
          </div>
        </div>
      </div>
    </Dialog>
  );
}
