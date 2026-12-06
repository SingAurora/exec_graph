import { Footprints } from 'lucide-react'
import type { ActionDocumentMode, ActionNode } from '../../entities/action/model/types'
import { getNodeCode } from '../../entities/action/lib/node-code'
import type { Graph } from '../../entities/graph/model/types'
import { GraphContextLink } from '../../entities/graph/ui/GraphContextLink'
import { formatFullPublicationTime, formatPublicationTime } from '../../shared/lib/date'
import { getMarkdownSummary } from '../../shared/lib/markdownSummary'

/** Published action log with a connected marker, publication time, and graph link below the title. */
export function ProfileTimelineItem({ node, graph, last = false, onOpenNode, onOpenGraph }: {
  node: ActionNode
  graph?: Graph
  last?: boolean
  onOpenNode: (node: ActionNode, mode: ActionDocumentMode) => void
  onOpenGraph?: (id: string) => void
}) {
  const summary = getMarkdownSummary(node.objectiveMarkdown ?? node.markdown)
  return (
    <article className="relative min-w-0 pb-7 pl-10 last:pb-1" data-timeline-node={node.uuid}>
      {!last && <span className="absolute bottom-0 left-[11px] top-6 w-px bg-line" />}
      <span className="absolute left-0 top-0 flex size-6 items-center justify-center rounded-full bg-soft text-signal"><Footprints size={13} strokeWidth={1.8} /></span>
      <button className="group block w-full min-w-0 rounded-sm border-0 bg-transparent p-0 text-left text-sm leading-6 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal" type="button" onClick={() => onOpenNode(node, 'objective')} title="查看行动">
        <span className="timeline-summary font-medium break-words leading-6 group-hover:text-signal">{summary || `行动 ${getNodeCode(node)}`}</span>
      </button>
      <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs leading-5 text-muted">
        <time className="tabular-nums" dateTime={node.createdAt} title={formatFullPublicationTime(node.createdAt)}>{formatPublicationTime(node.createdAt)}</time>
        {graph && onOpenGraph && <GraphContextLink id={graph.uuid} title={graph.title} onOpen={onOpenGraph} />}
      </div>
    </article>
  )
}
