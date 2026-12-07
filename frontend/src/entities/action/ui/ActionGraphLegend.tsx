import { MessageCircle } from 'lucide-react'
import { CitationStanceBadge, GraphLevelBadge } from './CitationStanceBadge'

/** Shared authorship, citation stance and depth legend for canvases and appearance previews. */
export function ActionGraphLegend({ compact = false }: { compact?: boolean } = {}) {
  const itemClass = `inline-flex items-center whitespace-nowrap gap-1.5`
  const lineClass = compact ? 'w-3' : 'w-4'
  return (
    <div className={`flex flex-wrap ${compact ? 'gap-x-2 text-[10px]' : 'gap-x-3 text-[11px]'} gap-y-1.5 leading-4 text-muted`}>
      <span className={itemClass}><i className={`${lineClass} border-t-2 border-muted`} />行动接续</span>
      <span className={itemClass}><i className={`${lineClass} border-t-2 border-dashed border-muted`} />引用表达</span>
      <span className={itemClass}><CitationStanceBadge stance="adopt" compact={compact} />认可</span>
      <span className={itemClass}><CitationStanceBadge stance="doubt" compact={compact} />质疑</span>
      <span className={itemClass}><CitationStanceBadge stance="reject" compact={compact} />反对</span>
      <span className={itemClass}>
        <MessageCircle size={compact ? 12 : 14} strokeWidth={2} fill="var(--surface)" className="shrink-0 text-copy" />
        含表达
      </span>
      <span className={itemClass}><GraphLevelBadge level={2} />节点层级</span>
    </div>
  )
}
