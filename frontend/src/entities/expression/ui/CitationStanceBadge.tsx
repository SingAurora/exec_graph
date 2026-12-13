import { Check, X } from 'lucide-react'

type Stance = 'adopt' | 'doubt' | 'reject'

const tone: Record<Stance, string> = {
  adopt: 'border-adopt text-adopt',
  doubt: 'border-warning text-warning',
  reject: 'border-coral text-coral',
}
const label: Record<Stance, string> = { adopt: '认可', doubt: '质疑', reject: '反对' }

/** 图例和详情统一使用的圆形引用态度标记；外圈与图内 SVG 标记保持同一尺寸。 */
export function CitationStanceBadge({ stance }: { stance: Stance }) {
  return (
    <span className={`inline-grid size-4 shrink-0 place-items-center rounded-full border-[1.5px] bg-surface ${tone[stance]}`} title={label[stance]}>
      {stance === 'adopt' ? <Check size={10} strokeWidth={3} /> : stance === 'doubt' ? <span className="text-[10px] font-semibold leading-none">?</span> : <X size={10} strokeWidth={3} />}
    </span>
  )
}
