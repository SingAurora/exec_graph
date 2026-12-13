import { Pin } from 'lucide-react'
import type { FocusEvent, MouseEvent } from 'react'
import type { ActionNode } from '../../../entities/expression/model/node-types'
import type { UserProfile } from '../../../entities/profile/model/types'
import { Avatar } from '../../../shared/ui/Avatar'
import type { CitationTier } from '../lib/layout'
import type { GraphHover } from './GraphTooltip'

const citationTierAvatarSize: Record<CitationTier, 'compact' | 'small' | 'medium'> = {
  0: 'compact',
  1: 'small',
  2: 'medium',
}

export type ActionGraphNodeButtonProps = {
  node: ActionNode
  author?: UserProfile
  authorName: string
  citationTier?: CitationTier
  isHighlightTip?: boolean
  isListHovered?: boolean
  selected?: boolean
  locatePulseSeq?: number
  outside?: boolean
  left: number
  top: number
  onSelect: (id: string) => void
  onShowHover: (kind: GraphHover['kind'], id: string, event: MouseEvent<Element> | FocusEvent<Element>) => void
  onHideHover: () => void
}

/** 画布节点交互按钮：按相对被引用分档展示三档尺寸的圆形作者头像，右下角按需标出钉住的链路锚点。 */
export function ActionGraphNodeButton({
  node,
  author,
  authorName,
  citationTier = 0,
  isHighlightTip,
  isListHovered,
  selected,
  locatePulseSeq = 0,
  outside,
  left,
  top,
  onSelect,
  onShowHover,
  onHideHover,
}: ActionGraphNodeButtonProps) {
  return (
    <button
      className="action-graph-node-target"
      style={{ left, top }}
      type="button"
      data-action-id={node.uuid}
      data-citation-tier={citationTier}
      data-highlight-tip={isHighlightTip ? 'true' : undefined}
      data-list-hovered={isListHovered ? 'true' : undefined}
      data-selected={selected ? 'true' : undefined}
      data-outside={outside ? 'true' : undefined}
      onClick={() => onSelect(node.uuid)}
      onMouseEnter={(event) => onShowHover('node', node.uuid, event)}
      onMouseLeave={onHideHover}
      onFocus={(event) => onShowHover('node', node.uuid, event)}
      onBlur={onHideHover}
    >
      {locatePulseSeq > 0 && (
        <span key={locatePulseSeq} className="action-graph-locate-pulse" data-locate-pulse={node.uuid} />
      )}
      <Avatar profile={author} label={authorName} size={citationTierAvatarSize[citationTier]} shape="circle" />
      {isHighlightTip && (
        <span
          className="pointer-events-none absolute -bottom-0.5 -right-0.5 inline-flex size-3.5 items-center justify-center rounded-full border border-line bg-surface text-ink shadow-[0_0_0_1px_var(--surface)]"
          data-highlight-tip-badge={node.uuid}
        >
          <Pin size={9} strokeWidth={2.3} />
        </span>
      )}
    </button>
  )
}
