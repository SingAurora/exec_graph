import { useDeferredValue, useMemo, useState } from 'react'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { ArrowRight, ArrowUpRight, Maximize2, X } from 'lucide-react'
import { Popover } from 'radix-ui'
import { getGraphActivity } from '../../../entities/graph/lib/activity'
import { readGraphPage } from '../../../entities/graph/api/graphs'
import type { GraphActivity } from '../../../entities/graph/model/types'
import { GraphAvatar } from '../../../entities/graph/ui/GraphAvatar'
import { DiscoverySearch } from '../../../features/search-discovery/ui/DiscoverySearch'
import { formatFullPublicationTime, formatPublicationTime } from '../../../shared/lib/date'
import { getSearchExcerpt } from '../../../shared/lib/search'
import { getMarkdownSummary } from '../../../shared/lib/markdownSummary'
import { firstLevelPageCache } from '../../../shared/lib/query-cache'
import { HighlightedText } from '../../../shared/ui/HighlightedText'
import { ListEmptyState } from '../../../shared/ui/empty-state/EmptyState'
import { ListSkeleton } from '../../../shared/ui/ListSkeleton'

type Props = {
  items: GraphActivity[]
  active?: boolean
  remote?: boolean
  onOpen: (id: string) => void
  onSearchAll: (keyword: string) => void
}

type PanelProps = {
  items: GraphActivity[]
  totalAll: number
  keyword: string
  loading: boolean
  hasMore: boolean
  loadingMore: boolean
  onKeywordChange: (value: string) => void
  onLoadMore: () => void
  onSelect: (id: string) => void
  onClose: () => void
}

const SIDEBAR_GRAPH_LIMIT = 3
const DISCOVERY_GRAPH_PAGE_SIZE = 20

/** 近期活跃图预览；左侧保持精简 3 条，点击「全部」可展开悬浮框浏览全站行动图。 */
export function RecentGraphsAside({ items, active = true, remote = false, onOpen, onSearchAll }: Props) {
  const [keyword, setKeyword] = useState('')
  const [popoverOpen, setPopoverOpen] = useState(false)
  const [popoverKeyword, setPopoverKeyword] = useState('')
  const query = useDeferredValue(keyword.trim())
  const deferredPopoverQuery = useDeferredValue(popoverKeyword.trim())

  const allGraphs = useInfiniteQuery({
    queryKey: ['graphs', 'discovery', 'all'],
    queryFn: ({ pageParam, signal }) => readGraphPage({ page: pageParam, pageSize: DISCOVERY_GRAPH_PAGE_SIZE, filter: 'all', keyword: '', sort: 'activity' }, signal),
    initialPageParam: 1,
    getNextPageParam: (lastPage, allPages) => lastPage.hasMore ? allPages.length + 1 : undefined,
    enabled: remote && active,
    ...firstLevelPageCache,
  })

  const search = useQuery({
    queryKey: ['graphs', 'discovery', 'sidebar-search', query],
    queryFn: ({ signal }) => readGraphPage({ page: 1, pageSize: DISCOVERY_GRAPH_PAGE_SIZE, filter: 'all', keyword: query, sort: 'activity' }, signal),
    enabled: Boolean(query),
  })

  const popoverSearch = useInfiniteQuery({
    queryKey: ['graphs', 'discovery', 'popover-search', deferredPopoverQuery],
    queryFn: ({ pageParam, signal }) => readGraphPage({ page: pageParam, pageSize: DISCOVERY_GRAPH_PAGE_SIZE, filter: 'all', keyword: deferredPopoverQuery, sort: 'activity' }, signal),
    initialPageParam: 1,
    getNextPageParam: (lastPage, allPages) => lastPage.hasMore ? allPages.length + 1 : undefined,
    enabled: remote && active && popoverOpen && Boolean(deferredPopoverQuery),
  })

  const remoteAllItems = useMemo(() => {
    const graphs = [...new Map((allGraphs.data?.pages ?? []).flatMap((page) => page.items).map((graph) => [graph.uuid, graph])).values()]
    return graphs.map((graph) => getGraphActivity(graph, []))
  }, [allGraphs.data?.pages])

  const remoteSearchItems = useMemo(() => {
    const graphs = [...new Map((popoverSearch.data?.pages ?? []).flatMap((page) => page.items).map((graph) => [graph.uuid, graph])).values()]
    return graphs.map((graph) => getGraphActivity(graph, []))
  }, [popoverSearch.data?.pages])

  const baseItems = remote ? remoteAllItems : items
  const totalCount = remote ? (allGraphs.data?.pages[0]?.total ?? baseItems.length) : items.length
  const sidebarSearchResults = (search.data?.items ?? []).map((graph) => getGraphActivity(graph, []))
  const visibleItems = query ? sidebarSearchResults : baseItems
  const totalSidebarSearch = search.data?.total ?? 0
  const loadingSidebar = (query && search.isLoading) || (!query && remote && allGraphs.isLoading)

  const localPopoverFiltered = useMemo(() => {
    if (!deferredPopoverQuery) return items
    const lower = deferredPopoverQuery.toLowerCase()
    return items.filter(({ graph }) => graph.title.toLowerCase().includes(lower) || (graph.description ?? '').toLowerCase().includes(lower))
  }, [items, deferredPopoverQuery])

  const panelItems = remote
    ? (deferredPopoverQuery ? remoteSearchItems : remoteAllItems)
    : localPopoverFiltered
  const panelHasMore = remote && (deferredPopoverQuery ? Boolean(popoverSearch.hasNextPage) : Boolean(allGraphs.hasNextPage))
  const panelLoadingMore = remote && (deferredPopoverQuery ? popoverSearch.isFetchingNextPage : allGraphs.isFetchingNextPage)
  const panelLoading = remote && (deferredPopoverQuery ? popoverSearch.isLoading : allGraphs.isLoading)

  const handlePopoverOpenChange = (next: boolean) => {
    setPopoverOpen(next)
    if (!next) setPopoverKeyword('')
  }

  const handleSelectFromPopover = (graphUuid: string) => {
    handlePopoverOpenChange(false)
    onOpen(graphUuid)
  }

  const handleLoadMore = () => {
    if (deferredPopoverQuery) {
      void popoverSearch.fetchNextPage()
      return
    }
    void allGraphs.fetchNextPage()
  }

  return (
    <aside className="sticky top-16 mt-4 min-w-0 rounded-lg bg-soft p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold leading-6" id="discovery-recent-graphs">{query ? '搜索结果' : '近期活跃的图'}</h2>
        {!query && totalCount > 0 && (
          <Popover.Root open={active && popoverOpen} onOpenChange={handlePopoverOpenChange}>
            <Popover.Trigger asChild>
              <button
                type="button"
                title="展开查看全部行动图"
                className="inline-flex shrink-0 items-center gap-1 rounded-md border-0 bg-transparent px-1.5 py-0.5 text-xs font-medium text-muted transition-colors hover:bg-surface hover:text-signal focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal"
              >
                <span>全部</span>
                <Maximize2 size={12} />
              </button>
            </Popover.Trigger>
            <Popover.Portal>
              <Popover.Content
                side="bottom"
                align="end"
                sideOffset={10}
                collisionPadding={16}
                className="z-[90] flex max-h-[min(68dvh,540px)] w-[min(460px,calc(100vw-32px))] flex-col overflow-hidden rounded-xl border border-line bg-surface text-ink shadow-app outline-none"
              >
                <AllGraphsPanel
                  items={panelItems}
                  totalAll={totalCount}
                  keyword={popoverKeyword}
                  loading={panelLoading}
                  hasMore={panelHasMore}
                  loadingMore={panelLoadingMore}
                  onKeywordChange={setPopoverKeyword}
                  onLoadMore={handleLoadMore}
                  onSelect={handleSelectFromPopover}
                  onClose={() => handlePopoverOpenChange(false)}
                />
              </Popover.Content>
            </Popover.Portal>
          </Popover.Root>
        )}
      </div>
      <div className="mt-3"><DiscoverySearch label="图" value={keyword} onChange={setKeyword} size="sidebar" clearLabel="清除图搜索" /></div>
      {query && <p className="mt-2 text-xs leading-5 text-muted">找到 {totalSidebarSearch} 个图</p>}
      {loadingSidebar
        ? <ListSkeleton rows={SIDEBAR_GRAPH_LIMIT} compact className="mt-4" />
        : visibleItems.length ? <div className="mt-3.5 divide-y divide-line/50">
          {visibleItems.slice(0, SIDEBAR_GRAPH_LIMIT).map(({ graph, participantCount, lastActionAt }) => {
            const summary = graph.description ? getMarkdownSummary(graph.description) : ''
            const excerpt = query && summary ? getSearchExcerpt(summary, query) : summary
            return (
              <button
                className="group block w-full cursor-pointer border-0 bg-transparent py-3.5 text-left first:pt-0 last:pb-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal"
                type="button"
                key={graph.uuid}
                onClick={() => onOpen(graph.uuid)}
              >
                <span className="flex min-w-0 items-center gap-2">
                  <GraphAvatar graph={graph} size="inline" />
                  <strong className="min-w-0 flex-1 truncate text-[13px] font-semibold leading-5 text-ink transition-colors group-hover:text-signal">
                    <HighlightedText text={graph.title} query={query} />
                  </strong>
                </span>
                {excerpt && (
                  <span className="mt-1.5 line-clamp-2 block text-xs leading-[1.6] text-copy transition-colors group-hover:text-ink">
                    <HighlightedText text={excerpt} query={query} />
                  </span>
                )}
                <span className="mt-1.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] leading-4 text-muted">
                  <span>{participantCount} 人参与</span>
                  {!query && lastActionAt && (
                    <>
                      <span>·</span>
                      <time dateTime={lastActionAt} title={`最近行动 ${formatFullPublicationTime(lastActionAt)}`}>
                        {formatPublicationTime(lastActionAt)}
                      </time>
                    </>
                  )}
                </span>
              </button>
            )
          })}
        </div> : <ListEmptyState compact />}
      {query && totalSidebarSearch > SIDEBAR_GRAPH_LIMIT && <button type="button" onClick={() => onSearchAll(query)} className="mt-4 inline-flex items-center gap-1.5 rounded-sm border-0 bg-transparent p-0 text-xs font-medium leading-5 text-signal hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal">查看更多<ArrowRight size={13} /></button>}
    </aside>
  )
}

/** 展开后的全部行动图悬浮列表面板；点击框外或按 Esc 自动收起。 */
export function AllGraphsPanel({
  items,
  totalAll,
  keyword,
  loading,
  hasMore,
  loadingMore,
  onKeywordChange,
  onLoadMore,
  onSelect,
  onClose,
}: PanelProps) {
  const trimmed = keyword.trim()
  const showSearch = totalAll > 5 || Boolean(trimmed)
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex shrink-0 items-center justify-between gap-3 border-b border-line px-4 py-3">
        <h3 className="text-sm font-semibold text-ink">全部行动图</h3>
        <button
          type="button"
          title="收起"
          onClick={onClose}
          className="inline-grid size-7 shrink-0 place-items-center rounded-md border-0 bg-transparent text-muted transition-colors hover:bg-soft hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal"
        >
          <X size={15} />
        </button>
      </div>

      {showSearch && (
        <div className="shrink-0 border-b border-line/70 px-4 py-2.5">
          <DiscoverySearch label="行动图" value={keyword} onChange={onKeywordChange} size="sidebar" clearLabel="清除行动图搜索" />
        </div>
      )}

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-1">
        {loading
          ? <ListSkeleton rows={4} compact className="py-3" />
          : items.length ? (
            <div className="divide-y divide-line/60">
              {items.map(({ graph, participantCount, actionCount, expressionCount, lastActionAt }) => {
                const summary = graph.description ? getMarkdownSummary(graph.description) : ''
                const excerpt = trimmed && summary ? getSearchExcerpt(summary, trimmed) : summary
                return (
                  <button
                    key={graph.uuid}
                    type="button"
                    onClick={() => onSelect(graph.uuid)}
                    className="group flex w-full cursor-pointer items-start gap-3 border-0 bg-transparent py-3.5 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal"
                  >
                    <GraphAvatar graph={graph} size="compact" />
                    <span className="grid min-w-0 flex-1 gap-1">
                      <strong className="truncate text-sm font-semibold leading-5 text-ink transition-colors group-hover:text-signal">
                        <HighlightedText text={graph.title} query={trimmed} />
                      </strong>
                      {excerpt && (
                        <span className="line-clamp-2 text-xs leading-5 text-copy transition-colors group-hover:text-ink">
                          <HighlightedText text={excerpt} query={trimmed} />
                        </span>
                      )}
                      <span className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] leading-5 text-muted">
                        <span>{participantCount} 人参与</span>
                        <span>{actionCount} 条行动</span>
                        <span>{expressionCount} 条表达</span>
                        {lastActionAt && (
                          <time dateTime={lastActionAt} title={formatFullPublicationTime(lastActionAt)}>
                            最近行动 {formatPublicationTime(lastActionAt)}
                          </time>
                        )}
                      </span>
                    </span>
                    <ArrowUpRight size={15} className="mt-0.5 shrink-0 text-muted transition-colors group-hover:text-signal" />
                  </button>
                )
              })}
            </div>
          ) : <ListEmptyState compact className="py-6" />}

        {hasMore && (
          <div className="border-t border-line/60 py-3 text-center">
            <button
              type="button"
              disabled={loadingMore}
              onClick={onLoadMore}
              className="rounded-md border border-line bg-transparent px-3 py-1.5 text-xs font-medium text-signal transition-colors hover:bg-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal"
            >
              {loadingMore ? '加载中…' : '加载更多'}
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
