import { Footprints, Link2 } from 'lucide-react'
import { useMemo } from 'react'
import { getActionContextIds } from '../../entities/action/lib/graph'
import type { ProfileHighlightEntry } from '../../entities/action/lib/profile-highlights'
import { getActionReferences } from '../../entities/action/lib/references'
import type { ActionDocumentMode, ActionNode } from '../../entities/action/model/types'
import type { Graph } from '../../entities/graph/model/types'
import { GraphContextLink } from '../../entities/graph/ui/GraphContextLink'
import { formatFullPublicationTime, formatPublicationTime } from '../../shared/lib/date'
import { getMarkdownSummary } from '../../shared/lib/markdownSummary'
import { RecordThumbnails } from '../../shared/ui/RecordThumbnails'
import { Tooltip } from '../../shared/ui/tooltip/Tooltip'

/** 精选表达的轻量策展卡片：沿用表达条目的标题、摘录、缩略图、所属图与引用/支撑指标，去掉重复作者信息，不暴露节点编号或 UUID。 */
export function ProfileHighlightItem({ entry: { node, markdown }, actions, graphs, onOpenNode, onOpenGraph }: {
  entry: ProfileHighlightEntry
  actions: ActionNode[]
  graphs: Graph[]
  onOpenNode: (node: ActionNode, mode: ActionDocumentMode) => void
  onOpenGraph?: (id: string) => void
}) {
  const title = node.expressionTitle?.trim()
  const summary = getMarkdownSummary(markdown)
  const graph = graphs.find((item) => item.uuid === node.graphUuid)
  const citationCount = useMemo(
    () => node.citationCount ?? getActionReferences(actions).filter((reference) => reference.isCitation && reference.source.uuid === node.uuid).length,
    [actions, node.citationCount, node.uuid],
  )
  const contextCount = useMemo(
    () => getActionContextIds(actions.filter((action) => action.graphUuid === node.graphUuid), node.uuid).size,
    [actions, node.graphUuid, node.uuid],
  )

  return (
    <article className="group relative isolate rounded-lg border border-line/80 bg-surface/60 px-4 py-3.5 transition-colors hover:border-line" data-highlight-node={node.uuid}>
      <button
        type="button"
        className="absolute inset-0 z-0 cursor-pointer rounded-lg border-0 bg-transparent p-0 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal"
        onClick={() => onOpenNode(node, 'expression')}
        title="阅读全文：表达"
      />
      <div className="pointer-events-none relative">
        {title && (
          <h4 className="truncate text-base font-semibold leading-[1.6] tracking-[-.02em] text-ink transition-colors group-hover:text-signal" title={title}>
            {title}
          </h4>
        )}
        <div className={title ? 'mt-2' : ''}>
          <p className={`line-clamp-3 break-words text-sm leading-[1.85] transition-colors ${summary ? (title ? 'text-copy group-hover:text-ink' : 'text-copy group-hover:text-signal') : 'text-muted'}`}>
            {summary || '暂无表达'}
          </p>
          <RecordThumbnails images={node.images} />
        </div>
        <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs leading-5 text-muted">
          {graph && (
            <div className="pointer-events-auto relative z-10 inline-flex min-w-0 max-w-full items-center leading-5">
              {onOpenGraph ? <GraphContextLink id={graph.uuid} title={graph.title} onOpen={onOpenGraph} /> : <span className="line-clamp-1 leading-5">{graph.title}</span>}
            </div>
          )}
          <time className="pointer-events-auto relative z-10 cursor-text tabular-nums" dateTime={node.createdAt} title={formatFullPublicationTime(node.createdAt)}>
            {formatPublicationTime(node.createdAt)}
          </time>
          <span className="pointer-events-auto relative z-10 ml-auto inline-flex items-center gap-3 leading-5">
            <Tooltip content={`${citationCount} 次被引用`}>
              <span className="inline-flex items-center gap-1 whitespace-nowrap tabular-nums" data-tooltip={`${citationCount} 次被引用`}>
                <Link2 size={12} />
                {citationCount}
              </span>
            </Tooltip>
            <Tooltip content={`${contextCount} 次行动支撑`}>
              <span className="inline-flex items-center gap-1 whitespace-nowrap tabular-nums" data-tooltip={`${contextCount} 次行动支撑`}>
                <Footprints size={12} />
                {contextCount}
              </span>
            </Tooltip>
          </span>
        </div>
      </div>
    </article>
  )
}
