import { MessageCircle, UsersRound } from 'lucide-react'
import { useEffect, useRef } from 'react'
import type { GraphActivity } from '../../../entities/graph/model/types'
import { GraphAvatar } from '../../../entities/graph/ui/GraphAvatar'
import { formatFullPublicationTime, formatPublicationTime } from '../../../shared/lib/date'
import { getMarkdownSummary } from '../../../shared/lib/markdownSummary'
import { getSearchExcerpt } from '../../../shared/lib/search'
import { observeListEnd } from '../../../shared/lib/useInfiniteList'
import { EmptyState, ListEmptyState } from '../../../shared/ui/empty-state/EmptyState'
import { HighlightedText } from '../../../shared/ui/HighlightedText'
import { ListEnd } from '../../../shared/ui/ListEnd'
import { Tooltip } from '../../../shared/ui/tooltip/Tooltip'

type Props = {
  items: GraphActivity[]
  searchQuery?: string
  active: boolean
  hasMore?: boolean
  loadingMore?: boolean
  onLoadMore?: () => void
  onOpenGraph: (graphUuid: string) => void
}

/** 发现页的公开行动图列表，支持关键词高亮、活跃指标展示与滚动加载。 */
export function DiscoveryGraphList({
  items,
  searchQuery,
  active,
  hasMore = false,
  loadingMore = false,
  onLoadMore,
  onOpenGraph,
}: Props) {
  const endRef = useRef<HTMLParagraphElement>(null)

  useEffect(() => observeListEnd(endRef.current, active && hasMore && !loadingMore && Boolean(onLoadMore), () => {
    onLoadMore?.()
  }), [active, hasMore, loadingMore, onLoadMore])

  if (!items.length) {
    return searchQuery?.trim()
      ? (
        <EmptyState compact title="没有找到匹配的行动图" description="换个关键词试试" />
      )
      : (
        <ListEmptyState />
      )
  }

  return (
    <div className="min-w-0">
      <section className="divide-y divide-line/60">
        {items.map(({ graph, participantCount, expressionCount, lastActionAt }) => {
          const summary = graph.description ? getMarkdownSummary(graph.description) : ''
          const excerpt = summary ? (searchQuery ? getSearchExcerpt(summary, searchQuery) : summary) : ''
          return (
            <article key={graph.uuid} className="group py-5" data-graph-id={graph.uuid}>
              <button
                type="button"
                className="flex w-full cursor-pointer items-start gap-3.5 rounded-lg border-0 bg-transparent p-0 text-left focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-signal"
                onClick={() => onOpenGraph(graph.uuid)}
              >
                <GraphAvatar graph={graph} size="card" />
                <div className="min-w-0 flex-1">
                  <h3 className="truncate text-base font-semibold leading-6 tracking-[-.02em] text-ink transition-colors group-hover:text-signal">
                    <HighlightedText text={graph.title} query={searchQuery} />
                  </h3>
                  <p className={`mt-1.5 line-clamp-2 text-sm leading-6 wrap-break-word transition-colors ${excerpt ? 'text-copy group-hover:text-ink' : 'text-muted'}`}>
                    {excerpt ? <HighlightedText text={excerpt} query={searchQuery} /> : '暂无简介'}
                  </p>
                  <div className="mt-2.5 flex flex-wrap items-center gap-x-3.5 gap-y-1 text-xs leading-5 text-muted">
                    <Tooltip content={`${participantCount} 人参与`}>
                      <span className="inline-flex items-center gap-1 whitespace-nowrap tabular-nums" data-tooltip={`${participantCount} 人参与`}>
                        <UsersRound size={12} />{participantCount}
                      </span>
                    </Tooltip>
                    <Tooltip content={`${expressionCount} 条表达`}>
                      <span className="inline-flex items-center gap-1 whitespace-nowrap tabular-nums" data-tooltip={`${expressionCount} 条表达`}>
                        <MessageCircle size={12} />{expressionCount}
                      </span>
                    </Tooltip>
                    {lastActionAt && (
                      <time className="ml-auto" dateTime={lastActionAt} title={`最近活跃 ${formatFullPublicationTime(lastActionAt)}`}>
                        最近活跃 {formatPublicationTime(lastActionAt)}
                      </time>
                    )}
                  </div>
                </div>
              </button>
            </article>
          )
        })}
      </section>
      <ListEnd ref={endRef} hasMore={hasMore && !loadingMore} className="py-7" />
    </div>
  )
}
