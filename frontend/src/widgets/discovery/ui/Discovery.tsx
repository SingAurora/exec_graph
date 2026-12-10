import { MessageCircle, Target } from 'lucide-react'
import { useInfiniteQuery } from '@tanstack/react-query'
import { type CSSProperties, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { getPublishedExpressions } from '../../../entities/action/lib/published'
import type { ActionDocumentMode, ActionNode } from '../../../entities/action/model/types'
import { sortExpressions } from '../../../entities/action/lib/sort-expressions'
import { ExpressionSortFilter, type ExpressionSort } from '../../../entities/action/ui/ExpressionSortFilter'
import { expressionKeys, readFeedExpressions } from '../../../entities/expression/api/expressions'
import { ExpressionListRow } from '../../../entities/expression/ui/ExpressionListRow'
import { getActiveGraphActivities } from '../../../entities/graph/lib/activity'
import { GraphContextLink } from '../../../entities/graph/ui/GraphContextLink'
import type { Graph } from '../../../entities/graph/model/types'
import { problemKeys, readDiscoveryProblems } from '../../../entities/problem/api/problems'
import type { ProblemFeedSort, ProblemView } from '../../../entities/problem/model/types'
import { ProblemSortFilter } from '../../../entities/problem/ui/ProblemSortFilter'
import type { DiscoveryUser } from '../../../entities/profile/api/profiles'
import type { UserProfile } from '../../../entities/profile/model/types'
import { useAuthStore } from '../../../features/auth/model/auth-store'
import { searchDiscoveryExpressions } from '../../../features/search-discovery/lib/search'
import { DiscoverySearch } from '../../../features/search-discovery/ui/DiscoverySearch'
import { firstLevelPageCache, useRefreshOnActivate } from '../../../shared/lib/query-cache'
import { rankSearchFields } from '../../../shared/lib/search'
import { observeListEnd } from '../../../shared/lib/useInfiniteList'
import { EmptyState } from '../../../shared/ui/empty-state/EmptyState'
import { ListEnd } from '../../../shared/ui/ListEnd'
import { ListSkeleton } from '../../../shared/ui/ListSkeleton'
import { TabsContent, TabsList, TabsRoot, TabsTrigger } from '../../../shared/ui/tabs/Tabs'
import { ActionPostList } from '../../action-posts/ui/ActionPostList'
import { ExpressionDetailModal } from '../../expression-detail/ui/ExpressionDetailModal'
import { DiscoveryProblemList } from './DiscoveryProblemList'
import { RecentGraphsAside } from './RecentGraphsAside'
import { RecentUsersAside } from './RecentUsersAside'

type DiscoveryTab = 'expressions' | 'problems'

type Props = {
  actions: ActionNode[]
  problems?: ProblemView[]
  graphs: Graph[]
  users: UserProfile[]
  active: boolean
  onOpenNode: (node: ActionNode, mode: ActionDocumentMode) => void
  onOpenExpression?: (graphUuid: string, nodeUuid: string) => void
  onOpenGraph: (id: string) => void
  onOpenProblem?: (graphUuid: string, problemUuid: string) => void
  onSearchGraphs?: (keyword: string) => void
  showAside?: boolean
  compactTop?: boolean
  remoteFeed?: boolean
}

/** 发现页：主栏专注跨图表达与开放问题，右侧边栏默认展示近期活跃的图与近期活跃的用户。 */
export function Discovery({
  actions,
  problems = [],
  graphs,
  users,
  active,
  onOpenNode,
  onOpenGraph,
  onOpenProblem,
  showAside = true,
  compactTop = false,
  remoteFeed = false,
}: Props) {
  const [tab, setTab] = useState<DiscoveryTab>('expressions')
  const [query, setQuery] = useState('')
  const [submittedQuery, setSubmittedQuery] = useState('')
  const [expressionSort, setExpressionSort] = useState<ExpressionSort>('citations')
  const [problemQuery, setProblemQuery] = useState('')
  const [submittedProblemQuery, setSubmittedProblemQuery] = useState('')
  const [problemSort, setProblemSort] = useState<ProblemFeedSort>('recent')
  const currentUserUuid = useAuthStore((state) => state.user?.uuid ?? '')
  const [readingExprUuid, setReadingExprUuid] = useState<string | null>(null)
  const exprEndRef = useRef<HTMLParagraphElement>(null)

  const {
    data: feed,
    isLoading,
    error,
    hasNextPage: hasMoreExpressions,
    isFetchingNextPage: loadingMoreExpressions,
    fetchNextPage: fetchMoreExpressions,
  } = useInfiniteQuery({
    queryKey: expressionKeys.feed(remoteFeed ? submittedQuery : '', remoteFeed ? expressionSort : 'citations'),
    queryFn: ({ pageParam, signal }) => readFeedExpressions({
      keyword: submittedQuery || undefined,
      sort: expressionSort,
      page: pageParam,
      pageSize: 20,
      signal,
    }),
    initialPageParam: 1,
    getNextPageParam: (lastPage, allPages) => lastPage.hasMore ? allPages.length + 1 : undefined,
    enabled: remoteFeed && active && tab === 'expressions',
    ...firstLevelPageCache,
  })
  useEffect(() => observeListEnd(
    exprEndRef.current,
    remoteFeed && active && tab === 'expressions' && Boolean(hasMoreExpressions) && !loadingMoreExpressions,
    () => { void fetchMoreExpressions() },
  ), [remoteFeed, active, tab, hasMoreExpressions, loadingMoreExpressions, fetchMoreExpressions])

  const {
    data: problemFeed,
    isLoading: problemsLoading,
    error: problemsError,
    hasNextPage: hasMoreProblems,
    isFetchingNextPage: loadingMoreProblems,
    fetchNextPage: fetchMoreProblems,
  } = useInfiniteQuery({
    queryKey: problemKeys.feed(remoteFeed ? submittedProblemQuery : '', remoteFeed ? problemSort : 'recent'),
    queryFn: ({ pageParam, signal }) => readDiscoveryProblems(pageParam, {
      keyword: submittedProblemQuery || undefined,
      sort: problemSort,
      signal,
    }),
    initialPageParam: 1,
    getNextPageParam: (lastPage, allPages) => lastPage.hasMore ? allPages.length + 1 : undefined,
    enabled: remoteFeed && active && tab === 'problems',
    ...firstLevelPageCache,
  })

  useRefreshOnActivate(remoteFeed && active, (client) => {
    void client.invalidateQueries({ queryKey: expressionKeys.all })
    void client.invalidateQueries({ queryKey: ['feed'] })
    void client.invalidateQueries({ queryKey: ['graphs', 'discovery'] })
  })

  const remotePaperExpressions = useMemo(() => {
    const seen = new Set<string>()
    const out = []
    for (const page of feed?.pages ?? []) {
      for (const item of page.items) {
        if (seen.has(item.uuid)) continue
        seen.add(item.uuid)
        out.push(item)
      }
    }
    return out
  }, [feed?.pages])
  const remoteProblems = useMemo(() => [...new Map((problemFeed?.pages ?? []).flatMap((page) => page.items).map((item) => [item.uuid, item])).values()], [problemFeed?.pages])

  const graphsById = useMemo(() => new Map(graphs.map((graph) => [graph.uuid, graph])), [graphs])
  const publicActions = useMemo(() => actions.filter((node) => graphsById.has(node.graphUuid)), [actions, graphsById])

  const localExpressions = useMemo(() => {
    const filtered = searchDiscoveryExpressions(getPublishedExpressions(publicActions), publicActions, submittedQuery)
    return sortExpressions(filtered, publicActions, expressionSort)
  }, [publicActions, submittedQuery, expressionSort])
  const expressionTotal = remoteFeed ? (feed?.pages[0]?.total ?? remotePaperExpressions.length) : localExpressions.length

  const localProblems = useMemo<ProblemView[]>(() => {
    if (remoteFeed) return []
    const enriched = problems
      .map((item) => {
        const graphTitle = item.graphTitle ?? graphsById.get(item.graphUuid)?.title
        const rank = rankSearchFields([item.title], [item.ruleText], submittedProblemQuery)
        return { rank, item: graphTitle && !item.graphTitle ? { ...item, graphTitle } : item }
      })
      .filter((entry) => entry.rank !== -1)

    enriched.sort((a, b) => {
      if (a.rank !== b.rank) return a.rank - b.rank
      if (problemSort === 'answers') return b.item.answerCount - a.item.answerCount || Date.parse(b.item.lastActivityAt) - Date.parse(a.item.lastActivityAt)
      if (problemSort === 'latest') return Date.parse(b.item.createdAt) - Date.parse(a.item.createdAt)
      return Date.parse(b.item.lastActivityAt) - Date.parse(a.item.lastActivityAt)
    })
    return enriched.map((entry) => entry.item)
  }, [graphsById, problemSort, problems, remoteFeed, submittedProblemQuery])
  const visibleProblems = remoteFeed ? remoteProblems : localProblems
  const problemTotal = remoteFeed ? (problemFeed?.pages[0]?.total ?? visibleProblems.length) : visibleProblems.length

  const graphActivities = useMemo(() => getActiveGraphActivities(graphs, publicActions), [graphs, publicActions])
  const localRecentUsers = useMemo<DiscoveryUser[]>(() => {
    if (remoteFeed) return []
    return users
      .map((user) => {
        const authored = publicActions.filter((node) => node.authorUuid === user.uuid)
        const recentTs = authored.reduce((max, node) => Math.max(max, Date.parse(node.createdAt) || 0), Date.parse(user.recentActionAt ?? '') || 0)
        return {
          ...user,
          recentActionAt: recentTs ? new Date(recentTs).toISOString() : user.recentActionAt,
          citationCount: 0,
          expressionCount: authored.filter((node) => Boolean(node.expressionMarkdown?.trim())).length,
          actionCount: authored.length,
          topExpressions: [],
        }
      })
      .sort((a, b) => (Date.parse(b.recentActionAt ?? '') || 0) - (Date.parse(a.recentActionAt ?? '') || 0))
  }, [remoteFeed, users, publicActions])

  const context = (node: ActionNode) => <GraphContextLink id={node.graphUuid} title={graphsById.get(node.graphUuid)?.title} onOpen={onOpenGraph} />
  const handleOpenProblem = (graphUuid: string, problemUuid: string) => {
    if (onOpenProblem) {
      onOpenProblem(graphUuid, problemUuid)
      return
    }
    window.location.hash = 'problem?' + new URLSearchParams({ graphUuid, problemUuid }).toString()
  }

  const headerRef = useRef<HTMLDivElement>(null)
  const [headerHeight, setHeaderHeight] = useState(104)
  useLayoutEffect(() => {
    const element = headerRef.current
    if (!element) return
    const update = () => setHeaderHeight(element.getBoundingClientRect().height)
    update()
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', update)
      return () => window.removeEventListener('resize', update)
    }
    const observer = new ResizeObserver(update)
    observer.observe(element)
    window.addEventListener('resize', update)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', update)
    }
  }, [tab, showAside, compactTop])

  const activeTabLoading = tab === 'expressions' ? isLoading : problemsLoading

  return (
    <section style={{ '--discovery-sticky-top': `${headerHeight + 4}px` } as CSSProperties}>
      <TabsRoot value={tab} onValueChange={(value) => setTab(value as DiscoveryTab)}>
        <div
          ref={headerRef}
          className={compactTop
            ? 'sticky top-0 z-20 bg-paper pt-3 pb-3'
            : 'sticky top-0 z-20 mt-[23px] bg-paper pb-3'}
        >
          <TabsList showDivider={false} compact>
            <TabsTrigger value="expressions"><span className="inline-flex items-center gap-1.5"><MessageCircle size={16} />表达</span></TabsTrigger>
            <TabsTrigger value="problems"><span className="inline-flex items-center gap-1.5"><Target size={16} />问题</span></TabsTrigger>
          </TabsList>
          <div className={showAside ? 'mt-3 grid grid-cols-[minmax(0,1fr)_240px] gap-7 max-[800px]:grid-cols-1' : 'mt-3'}>
            <div className="flex flex-wrap items-center gap-2.5">
              {tab === 'expressions' && (
                <>
                  <div className="min-w-0 flex-1">
                    <DiscoverySearch label="表达" placeholder="搜索表达标题或正文" value={query} size="wide" onChange={setQuery} onSubmit={() => setSubmittedQuery(query.trim())} onClear={() => { setQuery(''); setSubmittedQuery('') }} />
                  </div>
                  <ExpressionSortFilter value={expressionSort} onChange={setExpressionSort} size="wide" />
                </>
              )}
              {tab === 'problems' && (
                <>
                  <div className="min-w-0 flex-1">
                    <DiscoverySearch label="问题" placeholder="搜索问题标题或规则" value={problemQuery} size="wide" onChange={setProblemQuery} onSubmit={() => setSubmittedProblemQuery(problemQuery.trim())} onClear={() => { setProblemQuery(''); setSubmittedProblemQuery('') }} />
                  </div>
                  <ProblemSortFilter value={problemSort} onChange={setProblemSort} size="wide" />
                </>
              )}
            </div>
          </div>
        </div>
        {tab === 'expressions' && submittedQuery && !isLoading && <p className="mt-1 px-1 text-xs leading-5 text-muted">找到 {expressionTotal} 条表达</p>}
        {tab === 'problems' && submittedProblemQuery && !problemsLoading && <p className="mt-1 px-1 text-xs leading-5 text-muted">找到 {problemTotal} 个问题</p>}
        {tab === 'expressions' && remoteFeed && isLoading && <div className="pt-5"><ListSkeleton rows={3} /></div>}
        {tab === 'expressions' && remoteFeed && error && <p className="mt-4 px-1 text-sm text-coral">{error.message}</p>}
        {tab === 'problems' && remoteFeed && problemsLoading && <div className="pt-5"><ListSkeleton rows={3} /></div>}
        {tab === 'problems' && remoteFeed && problemsError && <p className="mt-4 px-1 text-sm text-coral">{problemsError.message}</p>}
        {(!remoteFeed || !activeTabLoading) && (
          <div className={showAside ? 'mt-1 grid grid-cols-[minmax(0,1fr)_240px] items-start gap-7 max-[800px]:grid-cols-1' : 'mt-1 grid grid-cols-1'}>
            <div className="min-w-0">
              <TabsContent value="expressions" keepMounted>
                {remoteFeed ? (
                  remotePaperExpressions.length === 0 ? (
                    submittedQuery ? (
                      <EmptyState compact title="没有找到匹配的表达" description="换个关键词试试" />
                    ) : (
                      <EmptyState title="还没有公开的表达" />
                    )
                  ) : (
                    <div className="min-w-0">
                      <section className="divide-y divide-line/60">
                        {remotePaperExpressions.map((expr) => (
                          <ExpressionListRow
                            key={expr.uuid}
                            expression={expr}
                            searchQuery={submittedQuery}
                            onOpen={(item) => setReadingExprUuid(item.uuid)}
                            onOpenGraph={onOpenGraph}
                          />
                        ))}
                      </section>
                      <ListEnd ref={exprEndRef} hasMore={Boolean(hasMoreExpressions)} className="py-7" />
                    </div>
                  )
                ) : (
                  <ActionPostList key={`${submittedQuery}:${expressionSort}`} nodes={localExpressions} actions={publicActions} users={users} mode="expression" searchQuery={submittedQuery} infinite showEnd active={active && tab === 'expressions'} onExplore={onOpenNode} renderContext={context} />
                )}
              </TabsContent>
              <TabsContent value="problems" keepMounted><DiscoveryProblemList problems={visibleProblems} searchQuery={submittedProblemQuery} active={active && tab === 'problems'} hasMore={remoteFeed ? Boolean(hasMoreProblems) : false} loadingMore={remoteFeed ? loadingMoreProblems : false} onLoadMore={remoteFeed ? () => { void fetchMoreProblems() } : undefined} onOpenProblem={handleOpenProblem} onOpenGraph={onOpenGraph} /></TabsContent>
            </div>
            {showAside && (
              <aside className="sticky top-(--discovery-sticky-top) flex flex-col gap-7 pt-2 max-[800px]:static max-[800px]:border-t max-[800px]:border-line max-[800px]:pt-6">
                <RecentGraphsAside items={graphActivities} active={active} remote={remoteFeed} onOpen={onOpenGraph} />
                <div className="border-t border-line/60 pt-6">
                  <RecentUsersAside items={localRecentUsers} active={active} remote={remoteFeed} />
                </div>
              </aside>
            )}
          </div>
        )}
      </TabsRoot>
      {readingExprUuid && (
        <ExpressionDetailModal
          expressionUuid={readingExprUuid}
          currentUserUuid={currentUserUuid}
          onClose={() => setReadingExprUuid(null)}
          onOpenExpression={(uuid) => setReadingExprUuid(uuid)}
          onOpenGraph={onOpenGraph}
        />
      )}
    </section>
  )
}
