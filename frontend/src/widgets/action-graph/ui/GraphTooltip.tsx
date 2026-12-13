import { createPortal } from 'react-dom'
import { Lightbulb, Link2, Target } from 'lucide-react'
import type { ActionNode, CitationStance } from '../../../entities/expression/model/node-types'
import type { ActionReference } from '../../../entities/expression/lib/references'
import { CitationStanceBadge } from '../../../entities/expression/ui/CitationStanceBadge'
import type { UserProfile } from '../../../entities/profile/model/types'
import { Avatar } from '../../../shared/ui/Avatar'
import { formatFullPublicationTime, formatPublicationTime } from '../../../shared/lib/date'
import { getMarkdownSummary } from '../../../shared/lib/markdownSummary'

/** Both pointer hover and keyboard focus reveal the same graph information. */
export type GraphHover = { kind: 'node' | 'reference'; id: string; left: number; top: number }

type CardProps = {
  node?: ActionNode
  reference?: ActionReference
  users: Map<string, UserProfile>
  citedByCount?: number
}

type Props = CardProps & {
  id: string
  hover: GraphHover
}

const stanceMeta: Record<CitationStance, { label: string; cls: string }> = {
  adopt: { label: '认可这条观点', cls: 'text-adopt' },
  doubt: { label: '质疑这条观点', cls: 'text-warning' },
  reject: { label: '反对这条观点', cls: 'text-coral' },
}

function getExpressionTitle(node: ActionNode): string {
  return node.expressionTitle?.trim() || node.title?.trim() || '未命名观点'
}

/** 节点与引用连线的悬浮预览卡片内容（纯展示，便于单测）。 */
export function GraphTooltipCard({ node, reference, users, citedByCount = 0 }: CardProps) {
  if (!node && !reference) return null

  if (node) {
    const author = users.get(node.authorUuid) ?? node.author
    const authorName = author?.name || node.authorUuid
    const summary = getMarkdownSummary(node.expressionMarkdown ?? node.markdown)
    return (
      <div className="space-y-2.5">
        <h4 className="line-clamp-2 text-sm font-semibold leading-5 text-ink">{getExpressionTitle(node)}</h4>
        <div className="flex items-center gap-2 text-xs text-muted">
          <Avatar profile={author} label={authorName} size="small" shape="circle" />
          <strong className="min-w-0 truncate text-xs font-medium text-ink">{authorName}</strong>
          <time className="ml-auto shrink-0 tabular-nums" dateTime={node.createdAt} title={formatFullPublicationTime(node.createdAt)}>
            {formatPublicationTime(node.createdAt)}
          </time>
        </div>
        {summary && (
          <p className="line-clamp-3 text-xs leading-5 text-muted">{summary}</p>
        )}
        {(citedByCount > 0 || node.problem?.title) && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-line/70 pt-2 text-[11px] text-muted">
            {citedByCount > 0 && (
              <span className="inline-flex items-center gap-1 tabular-nums text-copy">
                <Link2 size={12} className="shrink-0 text-signal" />
                被引用 {citedByCount} 次
              </span>
            )}
            {node.problem?.title && (
              <span className="inline-flex min-w-0 items-center gap-1 truncate">
                <Target size={12} className="shrink-0" />
                <span className="truncate">{node.problem.title}</span>
              </span>
            )}
          </div>
        )}
      </div>
    )
  }

  if (reference) {
    const stance: CitationStance = reference.stance ?? 'adopt'
    const meta = stanceMeta[stance]
    const sourceAuthor = (users.get(reference.source.authorUuid) ?? reference.source.author)?.name || reference.source.authorUuid
    const targetAuthor = (users.get(reference.target.authorUuid) ?? reference.target.author)?.name || reference.target.authorUuid
    const opinion = reference.opinion?.trim()
    return (
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2 text-xs font-medium">
          <span className="inline-flex items-center gap-1.5">
            <CitationStanceBadge stance={stance} />
            <span className={meta.cls}>{meta.label}</span>
          </span>
          {reference.createdAt && (
            <time className="shrink-0 font-normal tabular-nums text-muted" dateTime={reference.createdAt} title={formatFullPublicationTime(reference.createdAt)}>
              {formatPublicationTime(reference.createdAt)}
            </time>
          )}
        </div>
        {opinion && (
          <div className="space-y-1">
            <p className="text-[11px] font-medium text-muted">引用理由</p>
            <p className="whitespace-pre-wrap break-words rounded-md bg-soft/75 px-2.5 py-2 text-xs leading-5 text-copy">
              {opinion}
            </p>
          </div>
        )}
        <div className="space-y-1.5 border-t border-line/70 pt-2.5 text-[11px] leading-4">
          <p className="flex min-w-0 items-center gap-1.5">
            <Lightbulb size={12} className="shrink-0 text-signal" />
            <span className="shrink-0 text-muted">引用方 · {targetAuthor}：</span>
            <span className="min-w-0 truncate font-medium text-ink">{getExpressionTitle(reference.target)}</span>
          </p>
          <p className="flex min-w-0 items-center gap-1.5">
            <Link2 size={12} className="shrink-0 text-muted" />
            <span className="shrink-0 text-muted">被引用 · {sourceAuthor}：</span>
            <span className="min-w-0 truncate text-copy">{getExpressionTitle(reference.source)}</span>
          </p>
        </div>
      </div>
    )
  }

  return null
}

/** Compact previews stay outside the graph's scroll clipping boundary. */
export function GraphTooltip({ id, hover, node, reference, users, citedByCount }: Props) {
  if (!node && !reference) return null
  return (
    createPortal(
      <div
        id={id}
        className="action-graph-tooltip"
        style={{
          left: Math.max(12, Math.min(hover.left + 12, window.innerWidth - 332)),
          top: Math.max(12, Math.min(hover.top - 20, window.innerHeight - 360)),
        }}
      >
        <GraphTooltipCard node={node} reference={reference} users={users} citedByCount={citedByCount} />
      </div>,
      document.body,
    )
  )
}
