import { useCallback, useLayoutEffect, useMemo, useRef, useState, type ComponentProps } from 'react'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { PublicProfile } from '../widgets/profile/PublicProfile'
import type { ActivityDetailTab, ActivityTab } from '../widgets/feed/ActivityFeed'
import type { ActionNode } from '../entities/expression/model/node-types'
import type { ExpressionSort } from '../entities/expression/ui/ExpressionSortFilter'
import { expressionKeys, readProfileExpressionPage, readProfileHighlightExpressions } from '../entities/expression/api/expressions'
import type { ExpressionView } from '../entities/expression/model/types'
import type { Graph } from '../entities/graph/model/types'
import type { GraphSort } from '../entities/graph/ui/GraphSortFilter'
import { personalActionKeys, readProfilePersonalActions } from '../entities/personal-action/api/personal-actions'
import type { PersonalActionSort } from '../entities/personal-action/ui/ActionSortFilter'
import type { PersonalActionView } from '../entities/personal-action/model/types'
import type { ProblemFeedSort } from '../entities/problem/model/types'
import { profileCitationNetworkKey, profileStatsKey, profileTabKeys, readProfileCitationNetwork, readProfileGraphs, readProfileInfo, readProfileProblems, readProfileStats } from '../entities/profile/api/profiles'
import { readProfileSkills, skillKeys } from '../entities/skill/api/skills'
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

function personalActionToTimelineNode(item: PersonalActionView, index: number): ActionNode {
  return {
    uuid: item.uuid,
    graphUuid: '',
    number: index + 1,
    authorUuid: item.authorUuid,
    title: item.title,
    markdown: item.markdown,
    expressionCount: item.expressionCount,
    images: item.images,
    createdAt: item.createdAt,
  }
}

function highlightToNode(item: ExpressionView, index: number): ActionNode {
  return {
    uuid: item.uuid,
    graphUuid: item.graphUuid,
    number: index + 1,
    authorUuid: item.authorUuid,
    markdown: item.markdown,
    expressionTitle: item.title,
    expressionMarkdown: item.markdown,
    citationCount: item.citationCount,
    images: [],
    createdAt: item.createdAt,
  }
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
  const [actionSort, setActionSort] = useState<PersonalActionSort>('latest')
  const [graphSort, setGraphSort] = useState<GraphSort>('activity')

  const handleSearchSubmit = useCallback((targetTab: ActivityDetailTab, keyword: string) => {
    setQueries((current) => (current[targetTab] === keyword ? current : { ...current, [targetTab]: keyword }))
  }, [])

  const info = useQuery({ queryKey: ['profiles', userUuid, 'info'], queryFn: ({ signal }) => readProfileInfo(userUuid, signal), enabled: active && Boolean(userUuid), ...firstLevelPageCache })
  const stats = useQuery({ queryKey: profileStatsKey(userUuid), queryFn: ({ signal }) => readProfileStats(userUuid, signal), enabled: active && Boolean(userUuid), ...firstLevelPageCache })
  const highlights = useQuery({ queryKey: expressionKeys.highlights(userUuid), queryFn: ({ signal }) => readProfileHighlightExpressions(userUuid, signal), enabled: active && Boolean(userUuid) && tab === 'home', ...firstLevelPageCache })
  const citationNetwork = useQuery({ queryKey: profileCitationNetworkKey(userUuid), queryFn: ({ signal }) => readProfileCitationNetwork(userUuid, signal), enabled: active && Boolean(userUuid) && tab === 'home', ...firstLevelPageCache })
  const homeActions = useQuery({ queryKey: ['profiles', userUuid, 'home-personal-actions'], queryFn: ({ signal }) => readProfilePersonalActions(userUuid, { page: 1, pageSize: 50, signal }), enabled: active && Boolean(userUuid) && tab === 'home', ...firstLevelPageCache })
  const skills = useQuery({ queryKey: skillKeys.profileList(userUuid), queryFn: ({ signal }) => readProfileSkills(userUuid, signal), enabled: active && Boolean(userUuid) && tab === 'home', ...firstLevelPageCache })

  const expressions = useInfiniteQuery({
    queryKey: expressionKeys.profileList(userUuid, queries.expressions, expressionSort),
    queryFn: ({ pageParam, signal }) => readProfileExpressionPage(userUuid, { keyword: queries.expressions, sort: expressionSort, page: pageParam, pageSize: PROFILE_PAGE_SIZE, signal }),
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
    queryKey: personalActionKeys.profileList(userUuid, queries.actions, actionSort),
    queryFn: ({ pageParam, signal }) => readProfilePersonalActions(userUuid, { keyword: queries.actions, sort: actionSort, page: pageParam, pageSize: PROFILE_PAGE_SIZE, signal }),
    initialPageParam: 1,
    getNextPageParam: (lastPage, allPages) => lastPage.hasMore ? allPages.length + 1 : undefined,
    enabled: active && Boolean(userUuid) && tab === 'actions',
    ...firstLevelPageCache,
  })
  const graphList = useInfiniteQuery({
    queryKey: profileTabKeys.graphs(userUuid, queries.graphs, graphSort),
    queryFn: ({ pageParam, signal }) => readProfileGraphs(userUuid, PROFILE_PAGE_SIZE, signal, { keyword: queries.graphs, sort: graphSort, page: pageParam }),
    initialPageParam: 1,
    getNextPageParam: (lastPage, allPages) => lastPage.hasMore ? allPages.length + 1 : undefined,
    enabled: active && Boolean(userUuid) && tab === 'graphs',
    ...firstLevelPageCache,
  })

  useRefreshOnActivate(active && Boolean(userUuid), (client) => {
    void client.invalidateQueries({ queryKey: ['profiles', userUuid] })
    void client.invalidateQueries({ queryKey: expressionKeys.all })
    void client.invalidateQueries({ queryKey: personalActionKeys.all })
    void client.invalidateQueries({ queryKey: skillKeys.profileList(userUuid) })
  })

  const paperExpressions = useMemo(
    () => dedupeByUuid((expressions.data?.pages ?? []).map((page) => page.items)),
    [expressions.data?.pages],
  )
  const personalActions = useMemo(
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
  const homeTimelineNodes = useMemo(
    () => (homeActions.data?.items ?? []).map(personalActionToTimelineNode),
    [homeActions.data?.items],
  )
  const highlightNodes = useMemo(
    () => (highlights.data?.items ?? []).map(highlightToNode),
    [highlights.data?.items],
  )
  const highlightGraphs = useMemo<Graph[]>(() => {
    const seen = new Set<string>()
    const out: Graph[] = []
    for (const item of highlights.data?.items ?? []) {
      if (seen.has(item.graphUuid)) continue
      seen.add(item.graphUuid)
      out.push({
        uuid: item.graphUuid,
        title: item.graphTitle || '引文图',
        description: '',
        ownerUuid: item.authorUuid,
        participantUuids: [],
        createdAt: item.createdAt,
        updatedAt: item.updatedAt,
      })
    }
    return out
  }, [highlights.data?.items])
  const users = useMemo(() => (info.data ? [info.data] : []), [info.data])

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

  const tabErrors = useMemo(() => ({
    expressions: expressions.isError ? (expressions.error instanceof Error ? expressions.error.message : '加载观点列表失败，请重试') : null,
    problems: problems.isError ? (problems.error instanceof Error ? problems.error.message : '加载问题列表失败，请重试') : null,
    actions: actions.isError ? (actions.error instanceof Error ? actions.error.message : '加载行动列表失败，请重试') : null,
    graphs: graphList.isError ? (graphList.error instanceof Error ? graphList.error.message : '加载引文图列表失败，请重试') : null,
  }), [expressions.isError, expressions.error, problems.isError, problems.error, actions.isError, actions.error, graphList.isError, graphList.error])

  const { refetch: refetchExpressions } = expressions
  const { refetch: refetchProblems } = problems
  const { refetch: refetchActions } = actions
  const { refetch: refetchGraphs } = graphList
  const onRetryTab = useMemo(() => ({
    expressions: () => { void refetchExpressions() },
    problems: () => { void refetchProblems() },
    actions: () => { void refetchActions() },
    graphs: () => { void refetchGraphs() },
  }), [refetchExpressions, refetchProblems, refetchActions, refetchGraphs])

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
      graphs={graphItems}
      actions={[]}
      paperExpressions={paperExpressions}
      personalActions={personalActions}
      graphItems={graphItems}
      homeActions={homeTimelineNodes}
      homeGraphs={graphItems}
      problems={problemItems}
      highlightItems={highlightNodes}
      highlightActions={highlightNodes}
      highlightGraphs={highlightGraphs}
      highlightsLoading={tab === 'home' && highlights.isLoading}
      citationNetwork={citationNetwork.data}
      citationNetworkLoading={tab === 'home' && citationNetwork.isLoading}
      homeActionsLoading={tab === 'home' && homeActions.isLoading}
      skills={skills.data}
      skillsLoading={tab === 'home' && skills.isLoading}
      stats={stats.data}
      submittedQueries={queries}
      onSearchSubmit={handleSearchSubmit}
      expressionSort={expressionSort}
      onExpressionSortChange={setExpressionSort}
      problemSort={problemSort}
      onProblemSortChange={setProblemSort}
      actionSort={actionSort}
      onActionSortChange={setActionSort}
      graphSort={graphSort}
      onGraphSortChange={setGraphSort}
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
      tabErrors={tabErrors}
      onRetryTab={onRetryTab}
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
      {[...visited].map(([userUuid, request]) => {
        const isCurrent = userUuid === profileRoute.userUuid
        return (
          <div
            hidden={!isCurrent}
            key={userUuid}
            className={isCurrent ? 'flex min-h-0 flex-1 flex-col overflow-y-clip max-[800px]:overflow-visible' : undefined}
          >
            <ProfileSlot {...props} userUuid={userUuid} followingIds={followingIds} request={request} active={Boolean(props.active && isCurrent)} />
          </div>
        )
      })}
    </>
  )
}
