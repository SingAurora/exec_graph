import { MessageCircle, Target, UsersRound } from 'lucide-react'
import { useInfiniteQuery } from '@tanstack/react-query'
import { type CSSProperties, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { getActionExpression } from '../../../entities/action/lib/expressions'
import { getPublishedExpressions } from '../../../entities/action/lib/published'
import type { ActionDocumentMode, ActionNode } from '../../../entities/action/model/types'
import { sortExpressions } from '../../../entities/action/lib/sort-expressions'
import { ExpressionSortFilter, type ExpressionSort } from '../../../entities/action/ui/ExpressionSortFilter'
import { expressionKeys, readFeedExpressions } from '../../../entities/expression/api/expressions'
import { ExpressionListRow } from '../../../entities/expression/ui/ExpressionListRow'
import { getActiveGraphActivities } from '../../../entities/graph/lib/activity'
import { problemKeys, readDiscoveryProblems } from '../../../entities/problem/api/problems'
import type { ProblemFeedSort, ProblemView } from '../../../entities/problem/model/types'
import { ProblemSortFilter } from '../../../entities/problem/ui/ProblemSortFilter'
import { discoveryUserKeys, readDiscoveryUsers, type DiscoveryUser, type DiscoveryUserSort, type DiscoveryUserTopExpression } from '../../../entities/profile/api/profiles'
import { UserSortFilter } from '../../../entities/profile/ui/UserSortFilter'
import { useAuthStore } from '../../../features/auth/model/auth-store'
import { EmptyState } from '../../../shared/ui/empty-state/EmptyState'
import { ListEnd } from '../../../shared/ui/ListEnd'
import { ListSkeleton } from '../../../shared/ui/ListSkeleton'
import { firstLevelPageCache, useRefreshOnActivate } from '../../../shared/lib/query-cache'
import { rankSearchFields } from '../../../shared/lib/search'
import { observeListEnd } from '../../../shared/lib/useInfiniteList'
import { GraphContextLink } from '../../../entities/graph/ui/GraphContextLink'
import { searchDiscoveryExpressions } from '../../../features/search-discovery/lib/search'
import { DiscoverySearch } from '../../../features/search-discovery/ui/DiscoverySearch'
import type { Graph } from '../../../entities/graph/model/types'
import type { UserProfile } from '../../../entities/profile/model/types'
import { TabsContent, TabsList, TabsRoot, TabsTrigger } from '../../../shared/ui/tabs/Tabs'
import { ActionPostList } from '../../action-posts/ui/ActionPostList'
import { ExpressionDetailModal } from '../../expression-detail/ui/ExpressionDetailModal'
import { RecentGraphsAside } from './RecentGraphsAside'
import { DiscoveryProblemList } from './DiscoveryProblemList'
import { DiscoveryUserList } from './DiscoveryUserList'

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
  showRecentGraphs?: boolean
  compactTop?: boolean
  remoteFeed?: boolean
}

/** 跨图发现表达、图下问题与高被引用户：表达看高价值观点，问题看跨图命题演进，用户看持续被认可的作者。 */
export function Discovery({
  actions,
  problems = [],
  graphs,
  users,
  active,
  onOpenNode,
  onOpenExpression,
  onOpenGraph,
  onOpenProblem,
  showRecentGraphs = true,
  compactTop = false,
  remoteFeed = false,
}: Props) {
  const [tab, setTab] = useState<'expressions' | 'problems' | 'users'>('expressions')
  const [query, setQuery] = useState('')
  const [submittedQuery, setSubmittedQuery] = useState('')
  const [expressionSort, setExpressionSort] = useState<ExpressionSort>('citations')
  const [problemQuery, setProblemQuery] = useState('')
  const [submittedProblemQuery, setSubmittedProblemQuery] = useState('')
  const [problemSort, setProblemSort] = useState<ProblemFeedSort>('recent')
  const [userQuery, setUserQuery] = useState('')
  const [submittedUserQuery, setSubmittedUserQuery] = useState('')
  const currentUserUuid = useAuthStore((state) => state.user?.uuid ?? '')
  const [readingExprUuid, setReadingExprUuid] = useState<string | null>(null)
  const exprEndRef = useRef<HTMLParagraphElement>(null)
  const [userSort, setUserSort] = useState<DiscoveryUserSort>('citations')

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
  const {
    data: userFeed,
    isLoading: usersLoading,
    error: usersError,
    hasNextPage: hasMoreUsers,
    isFetchingNextPage: loadingMoreUsers,
    fetchNextPage: fetchMoreUsers,
  } = useInfiniteQuery({
    queryKey: discoveryUserKeys.list(remoteFeed ? submittedUserQuery : '', remoteFeed ? userSort : 'citations'),
    queryFn: ({ pageParam, signal }) => readDiscoveryUsers(pageParam, {
      keyword: submittedUserQuery || undefined,
      sort: userSort,
      signal,
    }),
    initialPageParam: 1,
    getNextPageParam: (lastPage, allPages) => lastPage.hasMore ? allPages.length + 1 : undefined,
    enabled: remoteFeed && active && tab === 'users',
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
  const remoteUsers = useMemo(() => [...new Map((userFeed?.pages ?? []).flatMap((page) => page.items).map((user) => [user.uuid, user])).values()], [userFeed?.pages])
  const remoteProblems = useMemo(() => [...new Map((problemFeed?.pages ?? []).flatMap((page) => page.items).map((item) => [item.uuid, item])).values()], [problemFeed?.pages])

  const sourceActions = actions
  const sourceGraphs = graphs
  const graphsById = useMemo(() => new Map(sourceGraphs.map((graph) => [graph.uuid, graph])), [sourceGraphs])

  const publicActions = useMemo(() => sourceActions.filter((node) => graphsById.has(node.graphUuid)), [sourceActions, graphsById])
  const sourceUsers = users

  const localExpressions = useMemo(() => {
    const filtered = searchDiscoveryExpressions(getPublishedExpressions(publicActions), publicActions, submittedQuery)
    return sortExpressions(filtered, publicActions, expressionSort)
  }, [publicActions, submittedQuery, expressionSort])
  const visibleExpressions = localExpressions
  const expressionTotal = remoteFeed ? (feed?.pages[0]?.total ?? remotePaperExpressions.length) : visibleExpressions.length

  const localDiscoveryUsers = useMemo<DiscoveryUser[]>(() => {
    if (remoteFeed) return []
    const byAuthor = new Map<string, ActionNode[]>()
    for (const action of publicActions) {
      const list = byAuthor.get(action.authorUuid) ?? []
      list.push(action)
      byAuthor.set(action.authorUuid, list)
    }
    const publishedSet = new Set(getPublishedExpressions(publicActions).map((node) => node.uuid))
    const graphNodeMap = new Map<string, ActionNode[]>()
    for (const action of publicActions) {
      const list = graphNodeMap.get(action.graphUuid) ?? []
      list.push(action)
      graphNodeMap.set(action.graphUuid, list)
    }
    const actionById = new Map(publicActions.map((node) => [node.uuid, node]))
    const citationTotals = new Map<string, number>()
    const nodeCitationCounts = new Map<string, number>()
    for (const action of publicActions) {
      for (const citation of action.citations ?? []) {
        nodeCitationCounts.set(citation.sourceUuid, (nodeCitationCounts.get(citation.sourceUuid) ?? 0) + 1)
        const src = actionById.get(citation.sourceUuid)
        if (!src) continue
        citationTotals.set(src.authorUuid, (citationTotals.get(src.authorUuid) ?? 0) + 1)
      }
    }

    const enriched: Array<{ item: DiscoveryUser; rank: number; recentTs: number }> = []
    for (const user of users) {
      const rank = rankSearchFields([user.name], [user.bio], submittedUserQuery)
      if (rank === -1) continue
      const userActions = byAuthor.get(user.uuid) ?? []
      const citationCount = citationTotals.get(user.uuid) ?? 0
      const expressionCount = userActions.filter((node) => publishedSet.has(node.uuid)).length
      const actionCount = userActions.length
      const recentActionAt = user.recentActionAt ?? userActions.reduce<string | undefined>((latest, node) => (!latest || Date.parse(node.createdAt) > Date.parse(latest) ? node.createdAt : latest), undefined)
      const topExpressions: DiscoveryUserTopExpression[] = userActions
        .map((node) => {
          const count = node.citationCount ?? nodeCitationCounts.get(node.uuid) ?? 0
          if (count <= 0) return null
          const expr = getActionExpression(graphNodeMap.get(node.graphUuid) ?? [], node.uuid)
          return {
            uuid: node.uuid,
            graphUuid: node.graphUuid,
            graphTitle: graphsById.get(node.graphUuid)?.title ?? '行动图',
            expressionTitle: node.expressionTitle,
            expressionMarkdown: expr.markdown,
            citationCount: count,
            createdAt: node.createdAt,
          }
        })
        .filter((entry): entry is NonNullable<typeof entry> => entry !== null)
        .sort((a, b) => b.citationCount - a.citationCount || Date.parse(b.createdAt) - Date.parse(a.createdAt))
        .slice(0, 2)
        .map((entry) => ({
          uuid: entry.uuid,
          graphUuid: entry.graphUuid,
          graphTitle: entry.graphTitle,
          expressionTitle: entry.expressionTitle,
          expressionMarkdown: entry.expressionMarkdown,
          citationCount: entry.citationCount,
        }))

      enriched.push({
        rank,
        recentTs: recentActionAt ? Date.parse(recentActionAt) : 0,
        item: {
          ...user,
          recentActionAt,
          citationCount,
          expressionCount,
          actionCount,
          topExpressions,
        },
      })
    }

    enriched.sort((a, b) => {
      if (a.rank !== b.rank) return a.rank - b.rank
      if (userSort === 'latest') {
        return 0
      }
      if (userSort === 'recent') {
        return b.recentTs - a.recentTs || b.item.citationCount - a.item.citationCount || b.item.expressionCount - a.item.expressionCount
      }
      return b.item.citationCount - a.item.citationCount || b.item.expressionCount - a.item.expressionCount || b.item.actionCount - a.item.actionCount || b.recentTs - a.recentTs
    })
    return enriched.map((entry) => entry.item)
  }, [remoteFeed, users, publicActions, graphsById, submittedUserQuery, userSort])

  const visibleUsers = remoteFeed ? remoteUsers : localDiscoveryUsers
  const userTotal = remoteFeed ? (userFeed?.pages[0]?.total ?? visibleUsers.length) : visibleUsers.length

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
      if (problemSort === 'answers') {
        return b.item.answerCount - a.item.answerCount || Date.parse(b.item.lastActivityAt) - Date.parse(a.item.lastActivityAt)
      }
      if (problemSort === 'latest') {
        return Date.parse(b.item.createdAt) - Date.parse(a.item.createdAt)
      }
      return Date.parse(b.item.lastActivityAt) - Date.parse(a.item.lastActivityAt)
    })
    return enriched.map((entry) => entry.item)
  }, [graphsById, problemSort, problems, remoteFeed, submittedProblemQuery])
  const visibleProblems = remoteFeed ? remoteProblems : localProblems
  const problemTotal = remoteFeed ? (problemFeed?.pages[0]?.total ?? visibleProblems.length) : visibleProblems.length

  const graphActivities = useMemo(() => getActiveGraphActivities(sourceGraphs, publicActions), [sourceGraphs, publicActions])
  const context = (node: ActionNode) => <GraphContextLink id={node.graphUuid} title={graphsById.get(node.graphUuid)?.title} onOpen={onOpenGraph} />
  const handleOpenProblem = (graphUuid: string, problemUuid: string) => {
    if (onOpenProblem) {
      onOpenProblem(graphUuid, problemUuid)
      return
    }
    window.location.hash = 'problem?' + new URLSearchParams({ graphUuid, problemUuid }).toString()
  }
  const handleOpenExpression = (graphUuid: string, nodeUuid: string) => {
    if (onOpenExpression) {
      onOpenExpression(graphUuid, nodeUuid)
      return
    }
    const found = publicActions.find((node) => node.uuid === nodeUuid)
    if (found) onOpenNode(found, 'expression')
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
  }, [tab, showRecentGraphs, compactTop])

  const activeTabLoading = tab === 'expressions' ? isLoading : tab === 'problems' ? problemsLoading : usersLoading

  return (
    <section style={{ '--discovery-sticky-top': `${headerHeight + 4}px` } as CSSProperties}>
      <TabsRoot value={tab} onValueChange={(value) => setTab(value as 'expressions' | 'problems' | 'users')}>
        <div
          ref={headerRef}
          className={compactTop
            ? 'sticky top-0 z-20 bg-paper pt-3 pb-3'
            : 'sticky top-0 z-20 mt-[23px] bg-paper pb-3'}
        >
          <TabsList showDivider={false} compact>
            <TabsTrigger value="expressions"><span className="inline-flex items-center gap-1.5"><MessageCircle size={16} />表达</span></TabsTrigger>
            <TabsTrigger value="problems"><span className="inline-flex items-center gap-1.5"><Target size={16} />问题</span></TabsTrigger>
            <TabsTrigger value="users"><span className="inline-flex items-center gap-1.5"><UsersRound size={16} />用户</span></TabsTrigger>
          </TabsList>
          <div className={showRecentGraphs ? 'mt-3 grid grid-cols-[minmax(0,1fr)_220px] gap-7 max-[800px]:grid-cols-1' : 'mt-3'}>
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
              {tab === 'users' && (
                <>
                  <div className="min-w-0 flex-1">
                    <DiscoverySearch label="用户" placeholder="搜索用户昵称或简介" value={userQuery} size="wide" onChange={setUserQuery} onSubmit={() => setSubmittedUserQuery(userQuery.trim())} onClear={() => { setUserQuery(''); setSubmittedUserQuery('') }} />
                  </div>
                  <UserSortFilter value={userSort} onChange={setUserSort} size="wide" />
                </>
              )}
            </div>
          </div>
        </div>
        {tab === 'expressions' && submittedQuery && !isLoading && <p className="mt-1 px-1 text-xs leading-5 text-muted">找到 {expressionTotal} 条表达</p>}
        {tab === 'problems' && submittedProblemQuery && !problemsLoading && <p className="mt-1 px-1 text-xs leading-5 text-muted">找到 {problemTotal} 个问题</p>}
        {tab === 'users' && submittedUserQuery && !usersLoading && <p className="mt-1 px-1 text-xs leading-5 text-muted">找到 {userTotal} 位用户</p>}
        {tab === 'expressions' && remoteFeed && isLoading && <div className="pt-5"><ListSkeleton rows={3} /></div>}
        {tab === 'expressions' && remoteFeed && error && <p className="mt-4 px-1 text-sm text-coral">{error.message}</p>}
        {tab === 'problems' && remoteFeed && problemsLoading && <div className="pt-5"><ListSkeleton rows={3} /></div>}
        {tab === 'problems' && remoteFeed && problemsError && <p className="mt-4 px-1 text-sm text-coral">{problemsError.message}</p>}
        {tab === 'users' && remoteFeed && usersLoading && <div className="pt-5"><ListSkeleton rows={3} /></div>}
        {tab === 'users' && remoteFeed && usersError && <p className="mt-4 px-1 text-sm text-coral">{usersError.message}</p>}
        {(!remoteFeed || !activeTabLoading) && (
          <div className={showRecentGraphs ? "mt-1 grid grid-cols-[minmax(0,1fr)_220px] items-start gap-7 max-[800px]:grid-cols-1" : "mt-1 grid grid-cols-1"}>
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
                  <ActionPostList key={`${submittedQuery}:${expressionSort}`} nodes={visibleExpressions} actions={publicActions} users={sourceUsers} mode="expression" searchQuery={submittedQuery} infinite showEnd active={active && tab === 'expressions'} onExplore={onOpenNode} renderContext={context} />
                )}
              </TabsContent>
              <TabsContent value="problems" keepMounted><DiscoveryProblemList problems={visibleProblems} searchQuery={submittedProblemQuery} active={active && tab === 'problems'} hasMore={remoteFeed ? Boolean(hasMoreProblems) : false} loadingMore={remoteFeed ? loadingMoreProblems : false} onLoadMore={remoteFeed ? () => { void fetchMoreProblems() } : undefined} onOpenProblem={handleOpenProblem} onOpenGraph={onOpenGraph} /></TabsContent>
              <TabsContent value="users" keepMounted><DiscoveryUserList users={visibleUsers} searchQuery={submittedUserQuery} active={active && tab === 'users'} hasMore={remoteFeed ? Boolean(hasMoreUsers) : false} loadingMore={remoteFeed ? loadingMoreUsers : false} onLoadMore={remoteFeed ? () => { void fetchMoreUsers() } : undefined} onOpenExpression={handleOpenExpression} /></TabsContent>
            </div>
            {showRecentGraphs && <RecentGraphsAside items={graphActivities} active={active} remote={remoteFeed} onOpen={onOpenGraph} />}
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
