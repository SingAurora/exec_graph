import type { ActionDocumentMode, ActionNode } from '../../entities/action/model/types'
import { GraphContextLink } from '../../entities/graph/ui/GraphContextLink'
import type { Graph } from '../../entities/graph/model/types'
import type { UserProfile } from '../../entities/profile/model/types'
import { formatFullPublicationTime, formatPublicationTime } from '../../shared/lib/date'
import { getMarkdownSummary } from '../../shared/lib/markdownSummary'
import { getNodeCode } from '../../entities/action/lib/node-code'
import { RecordThumbnails } from '../../shared/ui/RecordThumbnails'
import { ExpressionPostList } from '../expression-list/ui/ExpressionPostList'

/** Shows actions by title and expressions by body, using each document's actual image source. */
export function DashboardDocumentCard({ node, actions, users, graph, mode, compact = false, onOpenNode, onOpenGraph }: {
  node: ActionNode; actions: ActionNode[]; users: UserProfile[]; graph?: Graph; mode: ActionDocumentMode
  onOpenNode: (node: ActionNode, mode: ActionDocumentMode) => void; onOpenGraph: (id: string) => void
  compact?: boolean
}) {
  if (mode === 'expression') return (
    <ExpressionPostList nodes={[node]} actions={actions} users={users} mode="expression" dividers={false} onExplore={onOpenNode}
      renderContext={() => <GraphContextLink id={node.graphUuid} title={graph?.title} onOpen={onOpenGraph} />} />
  )
  const markdown = node.objectiveMarkdown ?? node.markdown
  const images = node.images
  const summary = getMarkdownSummary(markdown, node.title)
  return (
    <article className="group relative isolate min-w-0 rounded-md" data-node-id={node.uuid}>
      <button className="absolute inset-0 z-0 cursor-pointer rounded-lg border-0 bg-transparent p-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal" type="button" title="阅读全文：行动" onClick={() => onOpenNode(node, mode)} />
      <div className="pointer-events-none relative flex items-start gap-4">
        <div className="min-w-0 flex-1">
          <p className={`line-clamp-2 font-semibold leading-6 tracking-tight text-ink transition-colors group-hover:text-signal ${compact ? 'text-sm' : 'text-base'}`}>{summary || `行动 ${getNodeCode(node)}`}</p>
          <div className="mt-2 flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-xs leading-5 text-muted">
            {graph && <button className="pointer-events-auto min-w-0 max-w-full truncate border-0 bg-transparent p-0 text-xs text-muted hover:text-signal" type="button" onClick={() => onOpenGraph(graph.uuid)}>{graph.title}</button>}
            <time className="pointer-events-auto cursor-text" dateTime={node.createdAt} title={formatFullPublicationTime(node.createdAt)}>{formatPublicationTime(node.createdAt)}</time>
          </div>
        </div>
        {images.length > 0 && <RecordThumbnails images={images} size={compact ? 'coverSmall' : 'cover'} />}
      </div>
    </article>
  )
}
