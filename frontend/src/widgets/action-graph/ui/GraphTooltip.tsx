import { createPortal } from 'react-dom'
import type { ActionNode } from '../../../entities/action/model/types'
import type { ActionReference } from '../../../entities/action/lib/references'
import type { UserProfile } from '../../../entities/profile/model/types'
import { Avatar } from '../../../shared/ui/Avatar'
import { formatFullPublicationTime, formatPublicationTime } from '../../../shared/lib/date'
import { getMarkdownSummary } from '../../../shared/lib/markdownSummary'

/** Both pointer hover and keyboard focus reveal the same graph information. */
export type GraphHover = { kind: 'node' | 'reference'; id: string; left: number; top: number }

type Props = {
  id: string
  hover: GraphHover
  node?: ActionNode
  reference?: ActionReference
  users: Map<string, UserProfile>
  levels: Map<string, number>
}

/** Compact previews stay outside the graph's scroll clipping boundary. */
export function GraphTooltip({ id, hover, node, reference, users, levels }: Props) {
  if (!node && !reference) return null
  const status = reference?.stance
  const author = node ? users.get(node.authorUuid) : undefined
  return (
    createPortal(<div id={id} className="action-graph-tooltip" style={{
      left: Math.max(12, Math.min(hover.left + 12, window.innerWidth - 320)),
      top: Math.max(12, Math.min(hover.top - 20, window.innerHeight - 304)),
    }}>
      {node && <>
        <div className="action-graph-tooltip-kicker">节点 {node.code || node.number} · 深度 {levels.get(node.uuid)}</div>
        <h4>行动 {node.code || node.number}</h4>
        <div className="action-graph-tooltip-author"><Avatar profile={author} label={author?.name.slice(0, 1) ?? node.authorUuid.slice(0, 1)} size="small" /><strong>{author?.name ?? node.authorUuid}</strong><time dateTime={node.createdAt} title={formatFullPublicationTime(node.createdAt)}>{formatPublicationTime(node.createdAt)}</time></div>
        <div className="action-graph-tooltip-preview"><p className="post-summary-clamp">{getMarkdownSummary(node.objectiveMarkdown ?? node.markdown)}</p>{node.images[0] && <img src={node.images[0].url} alt={node.images[0].alt} />}</div>
      </>}
      {reference && <>
        <div className="action-graph-tooltip-kicker">{reference.isCitation ? '引用表达' : reference.incorporated ? '合入背景' : '承接行动'} · {reference.sameAuthor ? '同一作者' : '跨作者'}</div>
        <h4>{reference.source.code || reference.source.number} → {reference.target.code || reference.target.number}</h4>
        <p className="action-graph-tooltip-meta">节点 {reference.source.code || reference.source.number} → {reference.target.code || reference.target.number}</p>
        <p className="action-graph-tooltip-meta">{users.get(reference.source.authorUuid)?.name ?? reference.source.authorUuid} → {users.get(reference.target.authorUuid)?.name ?? reference.target.authorUuid}</p>
        <div className={`action-graph-tooltip-status ${status === 'reject' ? 'is-exception' : status === 'adopt' ? 'is-satisfied' : ''}`}>
          {!reference.isCitation ? '行动接续' : status === 'reject' ? '不采纳这条表达' : status === 'adopt' ? '采纳这条表达' : '对这条表达存疑'}
        </div>
      </>}
    </div>, document.body)
  )
}
