import { MessageCircle, UsersRound } from 'lucide-react'
import { useInfiniteQuery } from '@tanstack/react-query'
import { useDeferredValue, useMemo, useState } from 'react'
import { getActionExpression } from '../../../entities/action/lib/expressions'
import { getPublishedExpressions } from '../../../entities/action/lib/published'
import type { ActionDocumentMode, ActionNode } from '../../../entities/action/model/types'
import { ExpressionSortFilter, type ExpressionSort } from '../../../entities/action/ui/ExpressionSortFilter'
import { getActiveGraphActivities } from '../../../entities/graph/lib/activity'
import { feedKeys, readFeed } from '../../../entities/action/api/feed'
import { discoveryUserKeys, readDiscoveryUsers, type DiscoveryUser, type DiscoveryUserSort, type DiscoveryUserTopExpression } from '../../../entities/profile/api/profiles'
import { UserSortFilter } from '../../../entities/profile/ui/UserSortFilter'
import { ListSkeleton } from '../../../shared/ui/ListSkeleton'
import { firstLevelPageCache } from '../../../shared/lib/query-cache'
import { rankSearchFields } from '../../../shared/lib/search'
import { GraphContextLink } from '../../../entities/graph/ui/GraphContextLink'
import { searchDiscoveryExpressions } from '../../../features/search-discovery/lib/search'
import { DiscoverySearch } from '../../../features/search-discovery/ui/DiscoverySearch'
import type { Graph } from '../../../entities/graph/model/types'
import type { UserProfile } from '../../../entities/profile/model/types'
import { TabsContent, TabsList, TabsRoot, TabsTrigger } from '../../../shared/ui/tabs/Tabs'
import { ActionPostList } from '../../action-posts/ui/ActionPostList'
import { RecentGraphsAside } from './RecentGraphsAside'
import { DiscoveryUserList } from './DiscoveryUserList'

type Props = {
  actions: ActionNode[]
  graphs: Graph[]
  users: UserProfile[]
  active: boolean
  currentUserUuid?: string
  followingUserUuids?: string[]
  onOpenNode: (node: ActionNode, mode: ActionDocumentMode) => void
  onOpenExpression?: (graphUuid: string, nodeUuid: string) => void
  onOpenGraph: (id: string) => void
  onSetUserFollow?: (id: string, following: boolean) => boolean | Promise<boolean>
  onSearchGraphs?: (keyword: string) => void
  showRecentGraphs?: boolean
  remoteFeed?: boolean
}

/** 跨图发现表达与高被引用户：表达看高价值观点，用户看持续被引用与认可的作者。 */
export function Discovery({
  actions,
  graphs,
  users,
  active,
  currentUserUuid,
  followingUserUuids = [],
  onOpenNode,
  onOpenExpression,
  onOpenGraph,
  onSetUserFollow,
  showRecentGraphs = true,
  remoteFeed = false,
}: Props) {
  const [tab, setTab] = useState<'expressions' | 'users'>('expressions')
  const [query, setQuery] = useState('')
  const [expressionSort, setExpressionSort] = useState<ExpressionSort>('recent')
  const [userQuery, setUserQuery] = useState('')
  const [userSort, setUserSort] = useState<DiscoveryUserSort>('citations')
  const deferredQuery = useDeferredValue(query.trim())
  const deferredUserQuery = useDeferredValue(userQuery.trim())

  const { data: feed, isLoading, error, hasNextPage: hasMoreExpressions } = useInfiniteQuery({
    queryKey: feedKeys.feed('expressions', remoteFeed ? deferredQuery : '', remoteFeed ? expressionSort : 'recent'),
    queryFn: ({ pageParam, signal }) => readFeed('expressions', pageParam, {
      keyword: deferredQuery || undefined,
      sort: expressionSort,
      signal,
    }),
    initialPageParam: 1,
    getNextPageParam: (lastPage, allPages) => lastPage.hasMore ? allPages.length + 1 : undefined,
    enabled: remoteFeed && active && tab === 'expressions',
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
    queryKey: discoveryUserKeys.list(remoteFeed ? deferredUserQuery : '', remoteFeed ? userSort : 'citations'),
    queryFn: ({ pageParam, signal }) => readDiscoveryUsers(pageParam, {
      keyword: deferredUserQuery || undefined,
      sort: userSort,
      signal,
    }),
    initialPageParam: 1,
    getNextPageParam: (lastPage, allPages) => lastPage.hasMore ? allPages.length + 1 : undefined,
    enabled: remoteFeed && active && tab === 'users',
    ...firstLevelPageCache,
  })

  const feedActions = useMemo(() => [...new Map((feed?.pages ?? []).flatMap((page) => page.actions).map((node) => [node.uuid, node])).values()], [feed?.pages])
  const feedItems = useMemo(() => [...new Map((feed?.pages ?? []).flatMap((page) => page.items).map((node) => [node.uuid, node])).values()], [feed?.pages])
  const feedGraphs = useMemo(() => [...new Map((feed?.pages ?? []).flatMap((page) => page.graphs).map((graph) => [graph.uuid, graph])).values()], [feed?.pages])
  const remoteUsers = useMemo(() => [...new Map((userFeed?.pages ?? []).flatMap((page) => page.items).map((user) => [user.uuid, user])).values()], [userFeed?.pages])

  const sourceActions = remoteFeed ? feedActions : actions
  const sourceGraphs = remoteFeed ? feedGraphs : graphs
  const graphsById = useMemo(() => new Map(sourceGraphs.map((graph) => [graph.uuid, graph])), [sourceGraphs])

  const publicActions = useMemo(() => sourceActions.filter((node) => graphsById.has(node.graphUuid)), [sourceActions, graphsById])
  const sourceUsers = useMemo(() => {
    if (!remoteFeed) return users
    const byId = new Map(users.map((user) => [user.uuid, user]))
    for (const node of publicActions) if (node.author && !byId.has(node.author.uuid)) byId.set(node.author.uuid, node.author)
    return [...byId.values()]
  }, [publicActions, remoteFeed, users])

  const localCitationCounts = useMemo(() => {
    const counts = new Map<string, number>()
    for (const action of publicActions) {
      for (const citation of action.citations ?? []) counts.set(citation.sourceUuid, (counts.get(citation.sourceUuid) ?? 0) + 1)
    }
    return counts
  }, [publicActions])

  const remoteExpressions = useMemo(() => feedItems.length ? feedItems.filter((node) => graphsById.has(node.graphUuid)) : getPublishedExpressions(publicActions), [feedItems, graphsById, publicActions])
  const localExpressions = useMemo(() => {
    const filtered = searchDiscoveryExpressions(getPublishedExpressions(publicActions), publicActions, deferredQuery)
    if (expressionSort !== 'citations') return filtered
    return [...filtered].sort((a, b) => {
      const ca = a.citationCount ?? localCitationCounts.get(a.uuid) ?? 0
      const cb = b.citationCount ?? localCitationCounts.get(b.uuid) ?? 0
      return cb - ca || Date.parse(b.createdAt) - Date.parse(a.createdAt)
    })
  }, [publicActions, deferredQuery, expressionSort, localCitationCounts])
  const visibleExpressions = remoteFeed ? remoteExpressions : localExpressions
  const expressionTotal = remoteFeed ? (feed?.pages[0]?.total ?? visibleExpressions.length) : visibleExpressions.length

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
    const stanceCounts = new Map<string, { total: number; adopt: number; doubt: number; reject: number }>()
    const nodeCitationCounts = new Map<string, number>()
    for (const action of publicActions) {
      for (const citation of action.citations ?? []) {
        nodeCitationCounts.set(citation.sourceUuid, (nodeCitationCounts.get(citation.sourceUuid) ?? 0) + 1)
        const src = actionById.get(citation.sourceUuid)
        if (!src) continue
        const entry = stanceCounts.get(src.authorUuid) ?? { total: 0, adopt: 0, doubt: 0, reject: 0 }
        entry.total += 1
        if (citation.stance === 'adopt') entry.adopt += 1
        else if (citation.stance === 'doubt') entry.doubt += 1
        else if (citation.stance === 'reject') entry.reject += 1
        stanceCounts.set(src.authorUuid, entry)
      }
    }

    const enriched: Array<{ item: DiscoveryUser; rank: number; recentTs: number }> = []
    for (const user of users) {
      const rank = rankSearchFields([user.name], [user.bio], deferredUserQuery)
      if (rank === -1) continue
      const userActions = byAuthor.get(user.uuid) ?? []
      const stats = stanceCounts.get(user.uuid) ?? { total: 0, adopt: 0, doubt: 0, reject: 0 }
      const expressionCount = userActions.filter((node) => publishedSet.has(node.uuid)).length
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
          citationCount: stats.total,
          adoptCount: stats.adopt,
          doubtCount: stats.doubt,
          rejectCount: stats.reject,
          expressionCount,
          topExpressions,
        },
      })
    }

    enriched.sort((a, b) => {
      if (a.rank !== b.rank) return a.rank - b.rank
      if (userSort === 'recent') {
        return b.recentTs - a.recentTs || b.item.citationCount - a.item.citationCount || b.item.expressionCount - a.item.expressionCount
      }
      return b.item.citationCount - a.item.citationCount || b.item.adoptCount - a.item.adoptCount || b.item.expressionCount - a.item.expressionCount || b.recentTs - a.recentTs
    })
    return enriched.map((entry) => entry.item)
  }, [remoteFeed, users, publicActions, graphsById, deferredUserQuery, userSort])

  const visibleUsers = remoteFeed ? remoteUsers : localDiscoveryUsers
  const userTotal = remoteFeed ? (userFeed?.pages[0]?.total ?? visibleUsers.length) : visibleUsers.length

  const graphActivities = useMemo(() => getActiveGraphActivities(sourceGraphs, publicActions), [sourceGraphs, publicActions])
  const context = (node: ActionNode) => <GraphContextLink id={node.graphUuid} title={graphsById.get(node.graphUuid)?.title} onOpen={onOpenGraph} />
  const handleOpenExpression = (graphUuid: string, nodeUuid: string) => {
    if (onOpenExpression) {
      onOpenExpression(graphUuid, nodeUuid)
      return
    }
    const found = publicActions.find((node) => node.uuid === nodeUuid)
    if (found) onOpenNode(found, 'expression')
  }

  return (
    <section>
      <TabsRoot value={tab} onValueChange={(value) => setTab(value as 'expressions' | 'users')}>
        <div className="sticky top-0 z-20 mt-[23px] flex flex-wrap items-center justify-between gap-x-6 gap-y-2 bg-paper pb-1">
          <TabsList showDivider={false} compact>
            <TabsTrigger value="expressions"><span className="inline-flex items-center gap-1.5"><MessageCircle size={16} />表达</span></TabsTrigger>
            <TabsTrigger value="users"><span className="inline-flex items-center gap-1.5"><UsersRound size={16} />用户</span></TabsTrigger>
          </TabsList>
          {tab === 'expressions' && (
            <div className="flex flex-wrap items-center gap-2.5">
              <ExpressionSortFilter value={expressionSort} onChange={setExpressionSort} />
              <DiscoverySearch label="表达" placeholder="搜索表达标题或正文" value={query} onChange={setQuery} />
            </div>
          )}
          {tab === 'users' && (
            <div className="flex flex-wrap items-center gap-2.5">
              <UserSortFilter value={userSort} onChange={setUserSort} />
              <DiscoverySearch label="用户" placeholder="搜索用户昵称或简介" value={userQuery} onChange={setUserQuery} />
            </div>
          )}
        </div>
        {tab === 'expressions' && deferredQuery && !isLoading && <p className="mt-3 px-1 text-xs leading-5 text-muted">找到 {expressionTotal} 条表达</p>}
        {tab === 'users' && deferredUserQuery && !usersLoading && <p className="mt-3 px-1 text-xs leading-5 text-muted">找到 {userTotal} 位用户</p>}
        {tab === 'expressions' && remoteFeed && isLoading && <div className="pt-5"><ListSkeleton rows={3} /></div>}
        {tab === 'expressions' && remoteFeed && error && <p className="mt-4 px-1 text-sm text-coral">{error.message}</p>}
        {tab === 'users' && remoteFeed && usersLoading && <div className="pt-5"><ListSkeleton rows={3} /></div>}
        {tab === 'users' && remoteFeed && usersError && <p className="mt-4 px-1 text-sm text-coral">{usersError.message}</p>}
        {(!remoteFeed || !(tab === 'expressions' ? isLoading : usersLoading)) && (
          <div className={showRecentGraphs ? "mt-1 grid grid-cols-[minmax(0,1fr)_220px] items-start gap-7 max-[800px]:grid-cols-1" : "mt-1 grid grid-cols-1"}>
            <div className="min-w-0">
              <TabsContent value="expressions" keepMounted><ActionPostList key={`${deferredQuery}:${expressionSort}`} nodes={visibleExpressions} actions={publicActions} users={sourceUsers} mode="expression" searchQuery={deferredQuery} infinite={!remoteFeed} showEnd={!remoteFeed || !hasMoreExpressions} active={active && tab === 'expressions'} onExplore={onOpenNode} renderContext={context} /></TabsContent>
              <TabsContent value="users" keepMounted><DiscoveryUserList users={visibleUsers} currentUserUuid={currentUserUuid} followingUserUuids={followingUserUuids} searchQuery={deferredUserQuery} active={active && tab === 'users'} hasMore={remoteFeed ? Boolean(hasMoreUsers) : false} loadingMore={remoteFeed ? loadingMoreUsers : false} onLoadMore={remoteFeed ? () => { void fetchMoreUsers() } : undefined} onSetUserFollow={onSetUserFollow} onOpenExpression={handleOpenExpression} /></TabsContent>
            </div>
            {showRecentGraphs && <RecentGraphsAside items={graphActivities} active={active} remote={remoteFeed} onOpen={onOpenGraph} />}
          </div>
        )}
      </TabsRoot>
    </section>
  )
}
