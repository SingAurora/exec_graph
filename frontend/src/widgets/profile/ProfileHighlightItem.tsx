import { Link2 } from 'lucide-react'
import type { ProfileHighlightEntry } from '../../entities/action/lib/profile-highlights'
import { getNodeCode } from '../../entities/action/lib/node-code'
import { getActionReferences } from '../../entities/action/lib/references'
import type { ActionDocumentMode, ActionNode } from '../../entities/action/model/types'
import type { Graph } from '../../entities/graph/model/types'
import { GraphContextLink } from '../../entities/graph/ui/GraphContextLink'
import { formatFullPublicationTime, formatPublicationTime } from '../../shared/lib/date'
import { getMarkdownSummary } from '../../shared/lib/markdownSummary'
import { Tooltip } from '../../shared/ui/tooltip/Tooltip'

/** 精选表达的轻量策展卡片：聚焦标题、核心摘录、所属图锚点与引用数，不重复作者头像和昵称。 */
export function ProfileHighlightItem({ entry: { node, markdown }, actions, graphs, onOpenNode, onOpenGraph }: {
  entry: ProfileHighlightEntry
  actions: ActionNode[]
  graphs: Graph[]
  onOpenNode: (node: ActionNode, mode: ActionDocumentMode) => void
  onOpenGraph?: (id: string) => void
}) {
  const title = node.expressionTitle || `表达 ${getNodeCode(node)}`
  const summary = getMarkdownSummary(markdown)
  const graph = graphs.find((item) => item.uuid === node.graphUuid)
  const citationCount = node.citationCount ?? getActionReferences(actions).filter((reference) => reference.isCitation && reference.source.uuid === node.uuid).length

  return (
    <article className="rounded-lg border border-line/80 bg-surface/60 px-4 py-3.5 transition-colors hover:border-line" data-highlight-node={node.uuid}>
      <button
        type="button"
        className="group block w-full min-w-0 border-0 bg-transparent p-0 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal"
        onClick={() => onOpenNode(node, 'expression')}
        title="查看表达"
      >
        <h4 className="break-words text-[15px] font-semibold leading-6 text-ink group-hover:text-signal">{title}</h4>
        {summary && <p className="mt-1.5 line-clamp-3 break-words text-sm leading-6 text-copy">{summary}</p>}
      </button>
      <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs leading-5 text-muted">
        {graph && (onOpenGraph ? <GraphContextLink id={graph.uuid} title={graph.title} onOpen={onOpenGraph} /> : <span className="max-w-full truncate">{graph.title}</span>)}
        <span className="tabular-nums">节点 {getNodeCode(node)}</span>
        {citationCount > 0 && (
          <Tooltip content={`被引用 ${citationCount} 次`}>
            <span className="inline-flex items-center gap-1 whitespace-nowrap tabular-nums" data-tooltip={`被引用 ${citationCount} 次`}>
              <Link2 size={12} strokeWidth={1.8} />
              {citationCount}
            </span>
          </Tooltip>
        )}
        <time className="tabular-nums" dateTime={node.createdAt} title={formatFullPublicationTime(node.createdAt)}>{formatPublicationTime(node.createdAt)}</time>
      </div>
    </article>
  )
}
