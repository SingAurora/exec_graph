import { useCallback, useLayoutEffect, useMemo, useRef, useState, type ComponentProps } from 'react'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { PublicProfile } from '../widgets/profile/PublicProfile'
import type { ActivityDetailTab, ActivityTab } from '../widgets/feed/ActivityFeed'
import type { ExpressionSort } from '../entities/action/ui/ExpressionSortFilter'
import type { ProblemFeedSort } from '../entities/problem/model/types'
import { profileStatsKey, profileTabKeys, readProfileActions, readProfileExpressions, readProfileGraphs, readProfileHighlights, readProfileInfo, readProfileProblems, readProfileStats } from '../entities/profile/api/profiles'
import { ListSkeleton } from '../shared/ui/ListSkeleton'
import { firstLevelPageCache, useRefreshOnActivate } from '../shared/lib/query-cache'

const PROFILE_PAGE_SIZE = 20

const emptyQueries: Record<ActivityDetailTab, string> = {
  expressions: '',
  problems: '',
  actions: '',
  graphs: '',
}

function dedupeByUuid<T extends { uuid: string }>(lists: T[][]): T[] {
  const seen = new Set<string>()
  const result: T[] = []
  for (const list of lists) {
    for (const item of list) {
      if (seen.has(item.uuid)) continue
      seen.add(item.uuid)
      result.push(item)
    }
  }
  return result
}

// “我的”和用户主页共用界面；URL 可指定用户及直接打开的栏目。
function readProfileRoute(currentUserUuid: string) {
  const view = window.location.hash.split('?')[0]
  const query = new URLSearchParams(window.location.hash.split('?')[1])
  const tab = query.get('tab')
  const activityTabRequest: ComponentProps<typeof PublicProfile>['activityTabRequest'] = tab === 'home' || tab === 'actions' || tab === 'expressions' || tab === 'problems' || tab === 'graphs' ? { value: tab } : undefined
  return { userUuid: view === '#profile' ? query.get('userUuid') ?? '' : currentUserUuid, activityTabRequest }
}

type ProfilePageProps = Omit<ComponentProps<typeof PublicProfile>, 'profile' | 'following' | 'activityTabRequest' | 'tab' | 'onTabChange' | 'stats' | 'users' | 'graphs' | 'actions'> & { followingIds: string[] }
type ProfileSlotProps = ProfilePageProps & {
  userUuid: string
  followingIds: string[]
  request: ComponentProps<typeof PublicProfile>['activityTabRequest']
  active: boolean
}

/** 每个已访问主页独立读取资料，首次点进栏目时懒加载；搜索与排序走服务端分页，切回一级页面时静默刷新。 */
function ProfileSlot({ userUuid, followingIds, request, active, ...props }: ProfileSlotProps) {
  const [tab, setTab] = useState<ActivityTab>(request?.value ?? 'home')
  const [queries, setQueries] = useState(emptyQueries)
  const [expressionSort, setExpressionSort] = useState<ExpressionSort>('latest')
  const [problemSort, setProblemSort] = useState<ProblemFeedSort>('recent')

  const handleSearchSubmit = useCallback((targetTab: ActivityDetailTab, keyword: string) => {
    setQueries((current) => (current[targetTab] === keyword ? current : { ...current, [targetTab]: keyword }))
  }, [])

  const info = useQuery({ queryKey: ['profiles', userUuid, 'info'], queryFn: ({ signal }) => readProfileInfo(userUuid, signal), enabled: active && Boolean(userUuid), ...firstLevelPageCache })
  const stats = useQuery({ queryKey: profileStatsKey(userUuid), queryFn: ({ signal }) => readProfileStats(userUuid, signal), enabled: active && Boolean(userUuid), ...firstLevelPageCache })
  const highlights = useQuery({ queryKey: profileTabKeys.highlights(userUuid), queryFn: ({ signal }) => readProfileHighlights(userUuid, signal), enabled: active && Boolean(userUuid) && tab === 'home', ...firstLevelPageCache })
  const homeActions = useQuery({ queryKey: ['profiles', userUuid, 'home-actions'], queryFn: ({ signal }) => readProfileActions(userUuid, signal, { page: 1, pageSize: 50 }), enabled: active && Boolean(userUuid) && tab === 'home', ...firstLevelPageCache })

  const expressions = useInfiniteQuery({
    queryKey: profileTabKeys.expressions(userUuid, queries.expressions, expressionSort),
    queryFn: ({ pageParam, signal }) => readProfileExpressions(userUuid, signal, { keyword: queries.expressions, sort: expressionSort, page: pageParam, pageSize: PROFILE_PAGE_SIZE }),
    initialPageParam: 1,
    getNextPageParam: (lastPage, allPages) => lastPage.hasMore ? allPages.length + 1 : undefined,
    enabled: active && Boolean(userUuid) && tab === 'expressions',
    ...firstLevelPageCache,
  })
  const problems = useInfiniteQuery({
    queryKey: profileTabKeys.problems(userUuid, queries.problems, problemSort),
    queryFn: ({ pageParam, signal }) => readProfileProblems(userUuid, signal, { keyword: queries.problems, sort: problemSort, page: pageParam, pageSize: PROFILE_PAGE_SIZE }),
    initialPageParam: 1,
    getNextPageParam: (lastPage, allPages) => lastPage.hasMore ? allPages.length + 1 : undefined,
    enabled: active && Boolean(userUuid) && tab === 'problems',
    ...firstLevelPageCache,
  })
  const actions = useInfiniteQuery({
    queryKey: profileTabKeys.actions(userUuid, queries.actions),
    queryFn: ({ pageParam, signal }) => readProfileActions(userUuid, signal, { keyword: queries.actions, page: pageParam, pageSize: PROFILE_PAGE_SIZE }),
    initialPageParam: 1,
    getNextPageParam: (lastPage, allPages) => lastPage.hasMore ? allPages.length + 1 : undefined,
    enabled: active && Boolean(userUuid) && tab === 'actions',
    ...firstLevelPageCache,
  })
  const graphList = useInfiniteQuery({
    queryKey: profileTabKeys.graphs(userUuid, queries.graphs),
    queryFn: ({ pageParam, signal }) => readProfileGraphs(userUuid, PROFILE_PAGE_SIZE, signal, { keyword: queries.graphs, page: pageParam }),
    initialPageParam: 1,
    getNextPageParam: (lastPage, allPages) => lastPage.hasMore ? allPages.length + 1 : undefined,
    enabled: active && Boolean(userUuid) && tab === 'graphs',
    ...firstLevelPageCache,
  })

  useRefreshOnActivate(active && Boolean(userUuid), (client) => {
    void client.invalidateQueries({ queryKey: ['profiles', userUuid] })
  })

  const expressionItems = useMemo(
    () => dedupeByUuid((expressions.data?.pages ?? []).map((page) => page.items)),
    [expressions.data?.pages],
  )
  const actionItems = useMemo(
    () => dedupeByUuid((actions.data?.pages ?? []).map((page) => page.items)),
    [actions.data?.pages],
  )
  const problemItems = useMemo(
    () => dedupeByUuid((problems.data?.pages ?? []).map((page) => page.items)),
    [problems.data?.pages],
  )
  const graphItems = useMemo(
    () => dedupeByUuid((graphList.data?.pages ?? []).map((page) => page.items)),
    [graphList.data?.pages],
  )
  const contextActions = useMemo(
    () => dedupeByUuid([
      ...(expressions.data?.pages ?? []).map((page) => page.actions),
      ...(actions.data?.pages ?? []).map((page) => page.actions),
    ]),
    [expressions.data?.pages, actions.data?.pages],
  )
  const contextGraphs = useMemo(
    () => dedupeByUuid([
      ...(expressions.data?.pages ?? []).map((page) => page.graphs),
      ...(actions.data?.pages ?? []).map((page) => page.graphs),
      graphItems,
    ]),
    [expressions.data?.pages, actions.data?.pages, graphItems],
  )
  const users = useMemo(() => {
    if (!info.data) return []
    const byId = new Map([[info.data.uuid, info.data]])
    for (const node of contextActions) if (node.author && !byId.has(node.author.uuid)) byId.set(node.author.uuid, node.author)
    for (const node of homeActions.data?.actions ?? []) if (node.author && !byId.has(node.author.uuid)) byId.set(node.author.uuid, node.author)
    return [...byId.values()]
  }, [info.data, contextActions, homeActions.data?.actions])

  const totals = useMemo(() => ({
    expressions: expressions.data?.pages[0]?.total,
    problems: problems.data?.pages[0]?.total,
    actions: actions.data?.pages[0]?.total,
    graphs: graphList.data?.pages[0]?.total,
  }), [expressions.data?.pages, problems.data?.pages, actions.data?.pages, graphList.data?.pages])

  const hasMore = useMemo(() => ({
    expressions: Boolean(expressions.hasNextPage),
    problems: Boolean(problems.hasNextPage),
    actions: Boolean(actions.hasNextPage),
    graphs: Boolean(graphList.hasNextPage),
  }), [expressions.hasNextPage, problems.hasNextPage, actions.hasNextPage, graphList.hasNextPage])

  const loadingMore = useMemo(() => ({
    expressions: expressions.isFetchingNextPage,
    problems: problems.isFetchingNextPage,
    actions: actions.isFetchingNextPage,
    graphs: graphList.isFetchingNextPage,
  }), [expressions.isFetchingNextPage, problems.isFetchingNextPage, actions.isFetchingNextPage, graphList.isFetchingNextPage])

  const { hasNextPage: hasMoreExpressions, isFetchingNextPage: fetchingMoreExpressions, fetchNextPage: fetchMoreExpressions } = expressions
  const { hasNextPage: hasMoreProblems, isFetchingNextPage: fetchingMoreProblems, fetchNextPage: fetchMoreProblems } = problems
  const { hasNextPage: hasMoreActions, isFetchingNextPage: fetchingMoreActions, fetchNextPage: fetchMoreActions } = actions
  const { hasNextPage: hasMoreGraphs, isFetchingNextPage: fetchingMoreGraphs, fetchNextPage: fetchMoreGraphs } = graphList

  const loadMoreExpressions = useCallback(() => {
    if (hasMoreExpressions && !fetchingMoreExpressions) void fetchMoreExpressions()
  }, [hasMoreExpressions, fetchingMoreExpressions, fetchMoreExpressions])
  const loadMoreProblems = useCallback(() => {
    if (hasMoreProblems && !fetchingMoreProblems) void fetchMoreProblems()
  }, [hasMoreProblems, fetchingMoreProblems, fetchMoreProblems])
  const loadMoreActions = useCallback(() => {
    if (hasMoreActions && !fetchingMoreActions) void fetchMoreActions()
  }, [hasMoreActions, fetchingMoreActions, fetchMoreActions])
  const loadMoreGraphs = useCallback(() => {
    if (hasMoreGraphs && !fetchingMoreGraphs) void fetchMoreGraphs()
  }, [hasMoreGraphs, fetchingMoreGraphs, fetchMoreGraphs])
  const onLoadMore = useMemo(() => ({
    expressions: loadMoreExpressions,
    problems: loadMoreProblems,
    actions: loadMoreActions,
    graphs: loadMoreGraphs,
  }), [loadMoreExpressions, loadMoreProblems, loadMoreActions, loadMoreGraphs])

  if (info.isLoading) {
    return (
      <div className="pt-6"><ListSkeleton rows={4} /></div>
    )
  }
  if (info.isError || !info.data) {
    return (
      <p className="empty-state">用户不存在</p>
    )
  }
  return (
    <PublicProfile
      {...props}
      remote
      profile={info.data}
      users={users}
      graphs={contextGraphs}
      actions={contextActions}
      expressionItems={expressionItems}
      actionItems={actionItems}
      graphItems={graphItems}
      homeActions={homeActions.data?.actions ?? []}
      homeGraphs={homeActions.data?.graphs ?? []}
      problems={problemItems}
      highlightItems={highlights.data?.items}
      highlightActions={highlights.data?.actions}
      highlightGraphs={highlights.data?.graphs}
      stats={stats.data}
      submittedQueries={queries}
      onSearchSubmit={handleSearchSubmit}
      expressionSort={expressionSort}
      onExpressionSortChange={setExpressionSort}
      problemSort={problemSort}
      onProblemSortChange={setProblemSort}
      totals={totals}
      hasMore={hasMore}
      loadingMore={loadingMore}
      onLoadMore={onLoadMore}
      problemsLoaded={problems.isSuccess}
      graphsLoaded={graphList.isSuccess}
      active={active}
      activityTabRequest={request}
      tab={tab}
      onTabChange={setTab}
      expressionsLoading={tab === 'expressions' && expressions.isLoading}
      actionsLoading={tab === 'actions' && actions.isLoading}
      problemsLoading={tab === 'problems' && problems.isLoading}
      graphsLoading={tab === 'graphs' && graphList.isLoading}
      following={followingIds.includes(userUuid)}
    />
  )
}

/** 本人和公开主页共用页面；已访问用户保持挂载，分别保留栏目、筛选和时间线位置。 */
export function ProfilePage({ followingIds, ...props }: ProfilePageProps) {
  const [profileRoute, setProfileRoute] = useState(() => readProfileRoute(props.currentUserUuid))
  const [visited, setVisited] = useState(() => new Map([[profileRoute.userUuid, profileRoute.activityTabRequest]]))
  const lastProfileHash = useRef(window.location.hash)
  useLayoutEffect(() => {
    let previousView = window.location.hash.split('?')[0]
    const syncProfile = () => {
      const nextView = window.location.hash.split('?')[0]
      if (nextView === '#profile' || nextView === '#my') {
        const next = readProfileRoute(props.currentUserUuid)
        const returningFromGraph = ['#graph', '#problem', '#publish', '#action-archive'].includes(previousView) && lastProfileHash.current === window.location.hash
        setProfileRoute(next)
        setVisited((current) => {
          if (current.has(next.userUuid) && (returningFromGraph || !next.activityTabRequest)) return current
          return new Map(current).set(next.userUuid, next.activityTabRequest)
        })
        lastProfileHash.current = window.location.hash
      }
      previousView = nextView
    }
    window.addEventListener('hashchange', syncProfile)
    return () => window.removeEventListener('hashchange', syncProfile)
  }, [props.currentUserUuid])
  return (
    <>
      {[...visited].map(([userUuid, request]) => (
        <div hidden={userUuid !== profileRoute.userUuid} key={userUuid}>
          <ProfileSlot {...props} userUuid={userUuid} followingIds={followingIds} request={request} active={Boolean(props.active && userUuid === profileRoute.userUuid)} />
        </div>
      ))}
    </>
  )
}
