import { Footprints, Lightbulb, Link2 } from 'lucide-react'
import { useMemo } from 'react'
import { getActionContextIds } from '../../entities/expression/lib/graph'
import type { ProfileHighlightEntry } from '../../entities/profile/lib/profile-highlights'
import { getActionReferences } from '../../entities/expression/lib/references'
import type { ActionDocumentMode, ActionNode } from '../../entities/expression/model/node-types'
import type { Graph } from '../../entities/graph/model/types'
import { GraphContextLink } from '../../entities/graph/ui/GraphContextLink'
import { formatFullPublicationTime, formatPublicationTime } from '../../shared/lib/date'
import { getMarkdownSummary } from '../../shared/lib/markdownSummary'
import { RecordThumbnails } from '../../shared/ui/RecordThumbnails'
import { Tooltip } from '../../shared/ui/tooltip/Tooltip'

/** 精选观点手牌单卡：顶部索引角标与所属引文图、中部观点标题与摘录、底部时间与引用/行动指标，支持釉面微光与点击阅读。 */
export function ProfileHighlightItem({
  entry: { node, markdown },
  rank = 1,
  active = false,
  actions,
  graphs,
  onOpenNode,
  onOpenGraph,
}: {
  entry: ProfileHighlightEntry
  rank?: number
  active?: boolean
  actions: ActionNode[]
  graphs: Graph[]
  onOpenNode: (node: ActionNode, mode: ActionDocumentMode) => void
  onOpenGraph?: (id: string) => void
}) {
  const title = node.expressionTitle?.trim()
  const summary = getMarkdownSummary(markdown)
  const graph = graphs.find((item) => item.uuid === node.graphUuid)
  const hasImages = node.images.length > 0
  const rankLabel = String(rank).padStart(2, '0')
  const citationCount = useMemo(
    () => node.citationCount ?? getActionReferences(actions).filter((reference) => reference.isCitation && reference.source.uuid === node.uuid).length,
    [actions, node.citationCount, node.uuid],
  )
  const contextCount = useMemo(
    () => getActionContextIds(actions.filter((action) => action.graphUuid === node.graphUuid), node.uuid).size,
    [actions, node.graphUuid, node.uuid],
  )
  const summaryClamp = hasImages ? 'line-clamp-2' : title ? 'line-clamp-4' : 'line-clamp-5'

  return (
    <article
      className="profile-hand-card group relative isolate flex flex-col overflow-hidden px-3.5 py-3"
      data-highlight-node={node.uuid}
      data-active={active ? 'true' : undefined}
    >
      <span className="profile-hand-sheen" />
      <span className="profile-hand-rim" />
      <button
        type="button"
        className="absolute inset-0 z-0 cursor-pointer rounded-[14px] border-0 bg-transparent p-0 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal"
        onClick={() => onOpenNode(node, 'expression')}
        title="阅读全文：观点"
      />
      <div className="pointer-events-none relative flex min-h-0 flex-1 flex-col">
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-signal-soft px-2 py-0.5 text-[11px] font-bold leading-4 tabular-nums text-signal">
            <Lightbulb size={11} strokeWidth={2.2} />
            {rankLabel}
          </span>
          {graph && (
            <div className="pointer-events-auto relative z-10 inline-flex min-w-0 max-w-[126px] items-center text-[11px] leading-4 text-muted">
              {onOpenGraph ? (
                <GraphContextLink id={graph.uuid} title={graph.title} onOpen={onOpenGraph} />
              ) : (
                <span className="truncate leading-4">{graph.title}</span>
              )}
            </div>
          )}
        </div>

        {title && (
          <h4
            className={`mb-1.5 line-clamp-2 text-sm font-bold leading-[1.42] tracking-[-.015em] transition-colors ${active ? 'text-signal' : 'text-ink group-hover:text-signal'}`}
            title={title}
          >
            {title}
          </h4>
        )}

        <div className="min-h-0 flex-1">
          <p className={`${summaryClamp} break-words text-xs leading-[1.68] transition-colors ${summary ? (title ? 'text-copy group-hover:text-ink' : active ? 'text-signal' : 'text-copy group-hover:text-signal') : 'text-muted'}`}>
            {summary || '暂无观点'}
          </p>
          {hasImages && (
            <div className="-mt-1">
              <RecordThumbnails images={node.images} size="small" />
            </div>
          )}
        </div>

        <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-line/65 pt-2 text-[11px] leading-4 text-muted">
          <time
            className="pointer-events-auto relative z-10 cursor-text truncate tabular-nums"
            dateTime={node.createdAt}
            title={formatFullPublicationTime(node.createdAt)}
          >
            {formatPublicationTime(node.createdAt)}
          </time>
          <span className="pointer-events-auto relative z-10 inline-flex shrink-0 items-center gap-2.5">
            <Tooltip content={`${citationCount} 次被引用`}>
              <span className="inline-flex items-center gap-1 whitespace-nowrap tabular-nums" data-tooltip={`${citationCount} 次被引用`}>
                <Link2 size={11} />
                {citationCount}
              </span>
            </Tooltip>
            <Tooltip content={`${contextCount} 次行动支撑`}>
              <span className="inline-flex items-center gap-1 whitespace-nowrap tabular-nums" data-tooltip={`${contextCount} 次行动支撑`}>
                <Footprints size={11} />
                {contextCount}
              </span>
            </Tooltip>
          </span>
        </div>
      </div>
    </article>
  )
}
