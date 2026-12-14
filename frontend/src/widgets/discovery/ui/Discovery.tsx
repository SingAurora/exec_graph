import { Lightbulb, Target, UsersRound } from 'lucide-react'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { getPublishedExpressions } from '../../../entities/expression/lib/published'
import { parseExpressionSearchInput } from '../../../entities/expression/lib/tag-search'
import type { ActionDocumentMode, ActionNode } from '../../../entities/expression/model/node-types'
import { sortExpressions } from '../../../entities/expression/lib/sort-expressions'
import { ExpressionSortFilter, type ExpressionSort } from '../../../entities/expression/ui/ExpressionSortFilter'
import { ExpressionTagSearchInput } from '../../../entities/expression/ui/ExpressionTagSearchInput'
import { expressionKeys, readFeedExpressions, readUserExpressionTags } from '../../../entities/expression/api/expressions'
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
import { ListSkeleton } from '../../../shared/ui/ListSkeleton'
import { TabsContent, TabsList, TabsRoot, TabsTrigger } from '../../../shared/ui/tabs/Tabs'
import { DiscoveryExpressionsPane } from './DiscoveryExpressionsPane'
import { DiscoveryProblemList } from './DiscoveryProblemList'
import { DiscoveryUserGraphDialog } from './DiscoveryUserGraphDialog'
import { RecentGraphsAside } from './RecentGraphsAside'
import { RecentUsersAside } from './RecentUsersAside'

type DiscoveryTab = 'expressions' | 'problems'

type Props = {
  actions: ActionNode[]
  problems?: ProblemView[]
  graphs: Graph[]
  users: UserProfile[]
  active: boolean
  onOpenNode: (node: Pick<ActionNode, 'graphUuid' | 'uuid'>, mode: ActionDocumentMode) => void
  onOpenExpression?: (graphUuid: string, nodeUuid: string) => void
  onOpenGraph: (id: string) => void
  onOpenProblem?: (graphUuid: string, problemUuid: string) => void
  onSearchGraphs?: (keyword: string) => void
  showAside?: boolean
  compactTop?: boolean
  remoteFeed?: boolean
}

/** 发现页：主栏专注跨图观点与开放问题，右侧边栏默认展示参与最多的引文图与最多引用的用户。 */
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
  showAside = true,
  compactTop = false,
  remoteFeed = false,
}: Props) {
  const isAuthenticated = useAuthStore((s) => s.status === 'signed-in' && Boolean(s.user?.uuid))
  const canUseTagFilter = remoteFeed && isAuthenticated
  const [tab, setTab] = useState<DiscoveryTab>('expressions')
  const [userGraphOpen, setUserGraphOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [activeTag, setActiveTag] = useState('')
  const [submittedExprFilter, setSubmittedExprFilter] = useState({ keyword: '', exactTag: '', tagPrefix: '' })
  const [expressionSort, setExpressionSort] = useState<ExpressionSort>('citations')
  const [problemQuery, setProblemQuery] = useState('')
  const [submittedProblemQuery, setSubmittedProblemQuery] = useState('')
  const [problemSort, setProblemSort] = useState<ProblemFeedSort>('answers')
  const exprEndRef = useRef<HTMLParagraphElement>(null)

  const parsedExprSearch = useMemo(() => parseExpressionSearchInput(query, activeTag), [query, activeTag])
  const submittedQuery = submittedExprFilter.keyword
  const hasExprFilter = Boolean(submittedExprFilter.keyword || submittedExprFilter.exactTag || submittedExprFilter.tagPrefix)

  const userTagsQuery = useQuery({
    queryKey: expressionKeys.userTags(''),
    queryFn: ({ signal }) => readUserExpressionTags('', signal),
    enabled: canUseTagFilter && active && tab === 'expressions',
    ...firstLevelPageCache,
  })

  const {
    data: feed,
    isLoading,
    error,
    hasNextPage: hasMoreExpressions,
    isFetchingNextPage: loadingMoreExpressions,
    fetchNextPage: fetchMoreExpressions,
    refetch: refetchExpressions,
  } = useInfiniteQuery({
    queryKey: expressionKeys.feed(
      remoteFeed ? submittedExprFilter.keyword : '',
      remoteFeed ? expressionSort : 'citations',
      remoteFeed ? submittedExprFilter.exactTag : '',
      remoteFeed ? submittedExprFilter.tagPrefix : '',
    ),
    queryFn: ({ pageParam, signal }) => readFeedExpressions({
      keyword: submittedExprFilter.keyword || undefined,
      tag: submittedExprFilter.exactTag || undefined,
      tagPrefix: submittedExprFilter.tagPrefix || undefined,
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
    refetch: refetchProblems,
  } = useInfiniteQuery({
    queryKey: problemKeys.feed(remoteFeed ? submittedProblemQuery : '', remoteFeed ? problemSort : 'answers'),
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
        const authoredExpressions = authored.filter((node) => Boolean(node.expressionMarkdown?.trim()))
        const recentTs = authoredExpressions.reduce((max, node) => Math.max(max, Date.parse(node.createdAt) || 0), Date.parse(user.recentActionAt ?? '') || 0)
        return {
          ...user,
          recentActionAt: recentTs ? new Date(recentTs).toISOString() : user.recentActionAt,
          citationCount: 0,
          expressionCount: authoredExpressions.length,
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

  const listScrollRef = useRef<HTMLDivElement>(null)
  const scrollPositions = useRef<Partial<Record<DiscoveryTab, number>>>({})

  useLayoutEffect(() => {
    if (!active) return
    const frame = requestAnimationFrame(() => {
      if (listScrollRef.current) listScrollRef.current.scrollTop = scrollPositions.current[tab] ?? 0
    })
    return () => cancelAnimationFrame(frame)
  }, [tab, active])

  const switchTab = (next: DiscoveryTab) => {
    if (next === tab) return
    if (listScrollRef.current) scrollPositions.current[tab] = listScrollRef.current.scrollTop
    setTab(next)
  }

  const resetActiveScroll = () => {
    scrollPositions.current[tab] = 0
    if (listScrollRef.current) listScrollRef.current.scrollTop = 0
  }

  const submitExprSearch = () => {
    resetActiveScroll()
    const next = parseExpressionSearchInput(query, activeTag)
    setSubmittedExprFilter({
      keyword: next.keyword,
      exactTag: canUseTagFilter ? next.exactTag : '',
      tagPrefix: canUseTagFilter ? next.tagPrefix : '',
    })
  }

  const selectExprTag = (tag: string, remainingKeyword?: string) => {
    if (!canUseTagFilter) return
    resetActiveScroll()
    const nextKeyword = (remainingKeyword ?? (parsedExprSearch.mode === 'tag-typing' ? parsedExprSearch.keyword : query)).trim()
    setActiveTag(tag)
    setQuery(nextKeyword)
    setSubmittedExprFilter({ keyword: nextKeyword, exactTag: tag, tagPrefix: '' })
  }

  const clearExprTag = () => {
    resetActiveScroll()
    setActiveTag('')
    setSubmittedExprFilter({ keyword: query.trim(), exactTag: '', tagPrefix: '' })
  }

  const clearExprSearch = () => {
    resetActiveScroll()
    setActiveTag('')
    setQuery('')
    setSubmittedExprFilter({ keyword: '', exactTag: '', tagPrefix: '' })
  }

  return (
    <section className="flex min-h-0 flex-1 flex-col overflow-y-clip max-[800px]:h-auto max-[800px]:overflow-visible">
      <TabsRoot
        value={tab}
        onValueChange={(value) => switchTab(value as DiscoveryTab)}
        className="flex min-h-0 flex-1 flex-col overflow-y-clip max-[800px]:overflow-visible"
      >
        <div
          className={compactTop
            ? 'shrink-0 bg-paper pt-3 pb-3'
            : 'mt-[23px] shrink-0 bg-paper pb-3'}
        >
          <div className="flex items-center justify-between gap-3">
            <TabsList showDivider={false} compact>
              <TabsTrigger value="expressions"><span className="inline-flex items-center gap-1.5"><Lightbulb size={16} />观点</span></TabsTrigger>
              <TabsTrigger value="problems"><span className="inline-flex items-center gap-1.5"><Target size={16} />问题</span></TabsTrigger>
            </TabsList>
            <button
              type="button"
              data-open-user-graph
              title="展开查看全站用户引用图（被引用越多越显眼）"
              onClick={() => setUserGraphOpen(true)}
              className="inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-line/85 bg-surface px-3 text-xs font-medium text-copy transition hover:border-signal/45 hover:bg-signal-soft/45 hover:text-signal focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal"
            >
              <UsersRound size={14} className="text-signal" />
              用户图
            </button>
          </div>
          <div className={showAside ? 'mt-3 grid grid-cols-[minmax(0,1fr)_276px] gap-7 max-[800px]:grid-cols-1' : 'mt-3'}>
            <div className="flex flex-wrap items-center gap-2.5">
              {tab === 'expressions' && (
                <>
                  <div className="min-w-0 flex-1">
                    <ExpressionTagSearchInput
                      rawInput={query}
                      activeTag={activeTag}
                      parsed={parsedExprSearch}
                      tags={userTagsQuery.data?.items ?? []}
                      canUseTags={canUseTagFilter}
                      size="wide"
                      onRawInputChange={setQuery}
                      onSelectTag={selectExprTag}
                      onClearTag={clearExprTag}
                      onClearAll={clearExprSearch}
                      onSubmit={submitExprSearch}
                    />
                  </div>
                  <ExpressionSortFilter value={expressionSort} onChange={(next) => { resetActiveScroll(); setExpressionSort(next) }} size="wide" />
                </>
              )}
              {tab === 'problems' && (
                <>
                  <div className="min-w-0 flex-1">
                    <DiscoverySearch
                      label="问题"
                      placeholder="搜索问题标题或规则"
                      value={problemQuery}
                      size="wide"
                      onChange={setProblemQuery}
                      onSubmit={() => { resetActiveScroll(); setSubmittedProblemQuery(problemQuery.trim()) }}
                      onClear={() => { resetActiveScroll(); setProblemQuery(''); setSubmittedProblemQuery('') }}
                    />
                  </div>
                  <ProblemSortFilter value={problemSort} onChange={(next) => { resetActiveScroll(); setProblemSort(next) }} size="wide" />
                </>
              )}
            </div>
          </div>
        </div>
        <div className={showAside
          ? 'mt-1 grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_276px] grid-rows-[minmax(0,1fr)] gap-7 overflow-y-clip max-[800px]:grid-cols-1 max-[800px]:grid-rows-none max-[800px]:overflow-visible'
          : 'mt-1 grid min-h-0 flex-1 grid-cols-1 grid-rows-[minmax(0,1fr)] overflow-y-clip max-[800px]:grid-rows-none max-[800px]:overflow-visible'}
        >
          <div ref={listScrollRef} className="min-h-0 min-w-0 overflow-y-auto overscroll-contain list-scroll max-[800px]:mr-0 max-[800px]:overflow-visible max-[800px]:pr-0">
            {tab === 'expressions' && hasExprFilter && !isLoading && <p className="mt-1 px-1 text-xs leading-5 text-muted">找到 {expressionTotal} 条观点</p>}
            {tab === 'problems' && submittedProblemQuery && !problemsLoading && <p className="mt-1 px-1 text-xs leading-5 text-muted">找到 {problemTotal} 个问题</p>}
            <TabsContent value="expressions" keepMounted>
              <DiscoveryExpressionsPane
                remoteFeed={remoteFeed}
                active={active && tab === 'expressions'}
                isLoading={isLoading}
                error={error}
                hasFilter={hasExprFilter}
                searchQuery={submittedQuery}
                sort={expressionSort}
                remoteItems={remotePaperExpressions}
                localItems={localExpressions}
                publicActions={publicActions}
                users={users}
                hasMore={Boolean(hasMoreExpressions)}
                endRef={exprEndRef}
                renderContext={context}
                onRetry={() => { void refetchExpressions() }}
                onSelectTag={canUseTagFilter ? (tag) => selectExprTag(tag) : undefined}
                onOpenExpression={onOpenExpression}
                onOpenNode={onOpenNode}
                onOpenGraph={onOpenGraph}
              />
            </TabsContent>
            <TabsContent value="problems" keepMounted>
              {remoteFeed && problemsLoading ? (
                <div className="pt-5"><ListSkeleton rows={3} /></div>
              ) : remoteFeed && problemsError ? (
                <div className="empty-state">
                  <p className="text-coral">{problemsError.message}</p>
                  <button type="button" className="quiet-button" onClick={() => { void refetchProblems() }}>重试</button>
                </div>
              ) : (
                <DiscoveryProblemList problems={visibleProblems} searchQuery={submittedProblemQuery} active={active && tab === 'problems'} hasMore={remoteFeed ? Boolean(hasMoreProblems) : false} loadingMore={remoteFeed ? loadingMoreProblems : false} onLoadMore={remoteFeed ? () => { void fetchMoreProblems() } : undefined} onOpenProblem={handleOpenProblem} onOpenGraph={onOpenGraph} />
              )}
            </TabsContent>
          </div>
          {showAside && (
            <aside className="flex min-h-0 min-w-0 flex-col gap-4 overflow-y-auto overscroll-contain list-scroll pt-2 pb-6 max-[800px]:mr-0 max-[800px]:overflow-visible max-[800px]:pt-4 max-[800px]:pr-0">
              <RecentGraphsAside items={graphActivities} active={active} remote={remoteFeed} onOpen={onOpenGraph} />
              <RecentUsersAside items={localRecentUsers} active={active} remote={remoteFeed} />
            </aside>
          )}
        </div>
      </TabsRoot>
      <DiscoveryUserGraphDialog
        open={userGraphOpen}
        remote={remoteFeed}
        fallbackUsers={localRecentUsers}
        onOpenChange={setUserGraphOpen}
      />
    </section>
  )
}
