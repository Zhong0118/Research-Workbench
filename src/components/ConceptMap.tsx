import { CalendarCheck, Flag, FolderKanban, Hash, PackageCheck, SquareCheck } from 'lucide-react';

/**
 * 一屏讲清几样东西的关系（首启引导与使用指南共用）。
 * 项目 › 阶段 › 任务 是唯一的层级；交付物挂在阶段上；「今天要做」只是任务的一个视图。
 */
const ROWS = [
  { icon: FolderKanban, name: '项目', desc: '一个长期目标：一篇论文、一次客户交付、一门课。所有东西都归属于某个项目。', indent: 0 },
  { icon: Flag, name: '阶段', desc: '项目里有起止日期的一段，甘特图上的一条横条。', indent: 1 },
  { icon: SquareCheck, name: '任务', desc: '某个阶段里具体要做的一件事，可拆子步骤、开专注。', indent: 2 },
  { icon: PackageCheck, name: '交付物', desc: '阶段要交出去的成果（文档、代码包、报告），有验收状态；任务可以「支撑」它。', indent: 1 },
] as const;

const ASIDE = [
  { icon: CalendarCheck, name: '今天要做', desc: '不是另一种东西：给任务设了「截止」或「排期」，到那天就自动出现在首页。' },
  { icon: Hash, name: '标签 / 服务对象', desc: '#论文 这类标签只用来筛选；服务对象写「为谁做」，如客户或投稿会议。' },
] as const;

export function ConceptMap({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex w-full flex-col gap-3 text-left">
      <div className="flex flex-col gap-1.5">
        {ROWS.map((r) => (
          <div key={r.name} className="flex items-start gap-2" style={{ paddingLeft: r.indent * (compact ? 14 : 18) }}>
            {r.indent > 0 && (
              <span className="mt-[3px] shrink-0 text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                └
              </span>
            )}
            <span
              className="mt-[1px] flex h-5 w-5 shrink-0 items-center justify-center rounded-[var(--radius-sm)]"
              style={{ background: 'var(--accent-soft)', color: 'var(--accent-ink)' }}
            >
              <r.icon size={12} />
            </span>
            <span className="min-w-0 text-[12px] leading-relaxed">
              <strong className="font-semibold">{r.name}</strong>
              <span className="ml-1.5" style={{ color: 'var(--ink-secondary)' }}>{r.desc}</span>
            </span>
          </div>
        ))}
      </div>
      <div className="flex flex-col gap-1.5 pt-2.5" style={{ borderTop: '1px dashed var(--hairline-strong)' }}>
        {ASIDE.map((r) => (
          <div key={r.name} className="flex items-start gap-2">
            <span
              className="mt-[1px] flex h-5 w-5 shrink-0 items-center justify-center rounded-[var(--radius-sm)]"
              style={{ background: 'var(--badge-bg)', color: 'var(--ink-secondary)' }}
            >
              <r.icon size={12} />
            </span>
            <span className="min-w-0 text-[12px] leading-relaxed">
              <strong className="font-semibold">{r.name}</strong>
              <span className="ml-1.5" style={{ color: 'var(--ink-secondary)' }}>{r.desc}</span>
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
