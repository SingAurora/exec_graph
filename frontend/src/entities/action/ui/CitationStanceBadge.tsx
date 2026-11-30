import { Check, X } from 'lucide-react'

type Stance = 'adopt' | 'doubt' | 'reject'

const tone: Record<Stance, string> = {
  adopt: 'border-signal text-signal',
  doubt: 'border-warning text-warning',
  reject: 'border-coral text-coral',
}
const label: Record<Stance, string> = { adopt: '采纳', doubt: '存疑', reject: '不采纳' }

/** 图例和详情统一使用的圆形引用态度标记；外圈与图内 SVG 标记保持同一尺寸。 */
export function CitationStanceBadge({ stance, compact = false }: { stance: Stance; compact?: boolean }) {
  return (
    <span className={`inline-grid shrink-0 place-items-center rounded-full border-[1.5px] bg-surface ${compact ? 'size-4' : 'size-4'} ${tone[stance]}`} title={label[stance]}>
      {stance === 'adopt' ? <Check size={10} strokeWidth={3} /> : stance === 'doubt' ? <span className="text-[10px] font-semibold leading-none">?</span> : <X size={10} strokeWidth={3} />}
    </span>
  )
}

/** 节点层级标记与引用标记共用相同外径和视觉重量。 */
export function GraphLevelBadge({ level }: { level: number }) {
  return (
    <span className="inline-grid size-4 shrink-0 place-items-center rounded-full border-[1.5px] border-muted bg-surface text-[8px] font-medium leading-none text-muted" title={`节点层级 ${level}`}>{level}</span>
  )
}
