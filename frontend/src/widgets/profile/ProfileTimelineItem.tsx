import { ArrowUpRight, Footprints, Lightbulb } from 'lucide-react'
import type { CSSProperties } from 'react'
import type { ActionDocumentMode, ActionNode } from '../../entities/action/model/types'
import { getNodeCode } from '../../entities/action/lib/node-code'
import type { Graph } from '../../entities/graph/model/types'
import { GraphContextLink } from '../../entities/graph/ui/GraphContextLink'
import { formatFullPublicationTime, formatPublicationTime } from '../../shared/lib/date'
import { getMarkdownSummary } from '../../shared/lib/markdownSummary'
import { Tooltip } from '../../shared/ui/tooltip/Tooltip'

/** 个人主页时间线条目：分层展示行动标题、正文摘要与底部支撑数/时间，并支持入场与悬浮联动动效。 */
export function ProfileTimelineItem({
  node,
  graph,
  self = false,
  first = false,
  revealState,
  delayMs = 0,
  onOpenNode,
  onOpenGraph,
}: {
  node: ActionNode
  graph?: Graph
  self?: boolean
  first?: boolean
  revealState?: 'pending' | 'visible'
  delayMs?: number
  onOpenNode: (node: ActionNode, mode: ActionDocumentMode) => void
  onOpenGraph?: (id: string) => void
}) {
  const explicitTitle = node.title?.trim() || ''
  const summary = getMarkdownSummary(node.objectiveMarkdown ?? node.markdown)
  const heading = explicitTitle || summary || `行动 ${getNodeCode(node)}`
  const body = explicitTitle && summary && summary !== explicitTitle ? summary : ''

  const handleOpen = () => {
    if (!node.graphUuid) {
      const params = new URLSearchParams({ actionUuid: node.uuid })
      if (self) params.set('from', 'my')
      else if (node.authorUuid) params.set('fromUser', node.authorUuid)
      window.location.hash = 'action?' + params.toString()
      return
    }
    onOpenNode(node, 'objective')
  }

  return (
    <article
      className="profile-timeline-item group relative min-w-0 pb-4 pl-10 last:pb-0"
      data-timeline-node={node.uuid}
      data-reveal={revealState}
      style={{ '--timeline-delay': `${delayMs}ms` } as CSSProperties}
    >
      <span className="profile-timeline-dot absolute left-0 top-2.5 z-10 flex size-6 items-center justify-center rounded-full border border-signal/25 bg-surface text-signal transition-all duration-200 group-hover:scale-110 group-hover:border-signal group-hover:bg-signal group-hover:text-on-signal group-hover:shadow-[0_0_0_4px_var(--signal-soft)]">
        {first && (
          <span className="profile-timeline-pulse pointer-events-none absolute inset-0 rounded-full border border-signal/60" />
        )}
        <Footprints size={12} strokeWidth={1.9} />
      </span>

      <div className="profile-timeline-card relative rounded-lg px-3 py-2 transition-all duration-200 ease-out group-hover:translate-x-[3px] group-hover:bg-soft/65">
        <button
          className="absolute inset-0 z-0 cursor-pointer rounded-lg border-0 bg-transparent p-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal"
          type="button"
          onClick={handleOpen}
          title={`查看行动：${heading}`}
        />
        <div className="pointer-events-none relative">
          <div className="flex items-start justify-between gap-2">
            <h4 className="min-w-0 flex-1 truncate text-sm font-semibold leading-6 text-ink transition-colors group-hover:text-signal">
              {heading}
            </h4>
            <ArrowUpRight
              size={14}
              className="mt-1 shrink-0 -translate-x-1 text-muted opacity-0 transition-all duration-200 group-hover:translate-x-0 group-hover:text-signal group-hover:opacity-100"
            />
          </div>
          {body && (
            <p className="mt-1 line-clamp-2 text-xs leading-[1.7] text-copy transition-colors group-hover:text-ink/85">
              {body}
            </p>
          )}
          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] leading-5 text-muted">
            {node.expressionCount !== undefined && (
              <Tooltip content={`支撑 ${node.expressionCount} 条观点`}>
                <span
                  className="pointer-events-auto relative z-10 inline-flex items-center gap-1 whitespace-nowrap tabular-nums"
                  data-tooltip={`支撑 ${node.expressionCount} 条观点`}
                >
                  <Lightbulb size={11} />
                  {node.expressionCount}
                </span>
              </Tooltip>
            )}
            <time
              className="pointer-events-auto relative z-10 cursor-text tabular-nums"
              dateTime={node.createdAt}
              title={formatFullPublicationTime(node.createdAt)}
            >
              {formatPublicationTime(node.createdAt)}
            </time>
            {graph && onOpenGraph && (
              <span className="pointer-events-auto relative z-10 inline-flex min-w-0 max-w-full items-center">
                <GraphContextLink id={graph.uuid} title={graph.title} onOpen={onOpenGraph} />
              </span>
            )}
          </div>
        </div>
      </div>
    </article>
  )
}
