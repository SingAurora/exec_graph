import { useEffect, useRef } from 'react'
import { ArrowUpRight, Clock, Lightbulb, Target, UsersRound } from 'lucide-react'
import { observeListEnd, useInfiniteList } from '../../shared/lib/useInfiniteList'
import type { GraphActivity } from '../../entities/graph/model/types'
import { GraphAvatar } from '../../entities/graph/ui/GraphAvatar'
import { formatFullPublicationTime, formatPublicationTime } from '../../shared/lib/date'
import { HighlightedText } from '../../shared/ui/HighlightedText'
import { getSearchExcerpt } from '../../shared/lib/search'
import { getMarkdownSummary } from '../../shared/lib/markdownSummary'
import { ListEnd } from '../../shared/ui/ListEnd'
import { ListEmptyState } from '../../shared/ui/empty-state/EmptyState'
import { Tooltip } from '../../shared/ui/tooltip/Tooltip'

type Props = {
  items: GraphActivity[]
  onOpen: (id: string) => void
  infinite?: boolean
  active?: boolean
  dividers?: boolean
  searchQuery?: string
  showEnd?: boolean
  hasMore?: boolean
  loadingMore?: boolean
  onLoadMore?: () => void
}

/** Compact graph identities with optional retained infinite scrolling for discovery. */
export function GraphList({ items, onOpen, infinite = false, active = true, dividers = true, searchQuery, showEnd, hasMore: remoteHasMore, loadingMore = false, onLoadMore }: Props) {
  const local = useInfiniteList({ itemCount: items.length, infinite: infinite && !onLoadMore, active })
  const remoteEndRef = useRef<HTMLParagraphElement>(null)
  useEffect(() => observeListEnd(remoteEndRef.current, active && Boolean(onLoadMore) && Boolean(remoteHasMore) && !loadingMore, () => {
    onLoadMore?.()
  }), [active, loadingMore, onLoadMore, remoteHasMore])
  const endRef = onLoadMore ? remoteEndRef : local.endRef
  const effectiveHasMore = onLoadMore ? Boolean(remoteHasMore) : (infinite && local.hasMore)

  if (!items.length) {
    return (
      <ListEmptyState />
    )
  }
  return (
    <div>
      <div className={dividers ? 'divide-y divide-line/60' : ''}>
        {(infinite && !onLoadMore ? items.slice(0, local.visibleCount) : items).map(({ graph, participantCount, problemCount, expressionCount, lastActionAt }) => <button key={graph.uuid} type="button" onClick={() => onOpen(graph.uuid)} className="group flex w-full cursor-pointer items-start gap-3.5 rounded-md border-0 bg-transparent px-2 py-5 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal">
          <GraphAvatar graph={graph} />
          <span className="grid min-w-0 flex-1 gap-1.5">
            <strong className="text-base font-semibold leading-6 transition-colors group-hover:text-signal"><HighlightedText text={graph.title} query={searchQuery} /></strong>
            {graph.description && <span className="line-clamp-2 text-sm leading-6 text-copy transition-colors group-hover:text-ink"><HighlightedText text={searchQuery ? getSearchExcerpt(getMarkdownSummary(graph.description), searchQuery) : getMarkdownSummary(graph.description)} query={searchQuery} /></span>}
            <span className="flex flex-wrap items-center gap-x-3.5 gap-y-1 text-xs leading-5 text-muted">
              <Tooltip content={`${participantCount} 人参与`}><span className="inline-flex items-center gap-1 whitespace-nowrap tabular-nums" data-tooltip={`${participantCount} 人参与`}><UsersRound size={12} />{participantCount}</span></Tooltip>
              <Tooltip content={`${expressionCount} 条观点`}><span className="inline-flex items-center gap-1 whitespace-nowrap tabular-nums" data-tooltip={`${expressionCount} 条观点`}><Lightbulb size={12} />{expressionCount}</span></Tooltip>
              <Tooltip content={`${problemCount} 个问题`}><span className="inline-flex items-center gap-1 whitespace-nowrap tabular-nums" data-tooltip={`${problemCount} 个问题`}><Target size={12} />{problemCount}</span></Tooltip>
              {lastActionAt && (
                <Tooltip content={`最近活跃：${formatFullPublicationTime(lastActionAt)}`}>
                  <span className="inline-flex items-center gap-1 whitespace-nowrap" data-tooltip={`最近活跃：${formatFullPublicationTime(lastActionAt)}`}>
                    <Clock size={12} />
                    <time dateTime={lastActionAt}>{formatPublicationTime(lastActionAt)}</time>
                  </span>
                </Tooltip>
              )}
            </span>
          </span>
          <ArrowUpRight size={17} className="mt-1 shrink-0 text-muted transition-colors group-hover:text-signal" />
        </button>)}
      </div>
      {(showEnd ?? (infinite || Boolean(onLoadMore))) && <ListEnd ref={endRef} hasMore={effectiveHasMore} className="py-7" />}
    </div>
  )
}
