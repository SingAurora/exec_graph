import { Link2, MessageCircle } from 'lucide-react'
import { useInfiniteQuery } from '@tanstack/react-query'
import { useDeferredValue, useMemo, useState } from 'react'
import { getPublishedExpressions } from '../../../entities/action/lib/published'
import { getActionReferences } from '../../../entities/action/lib/references'
import { searchCitationReferences } from '../../../entities/action/lib/search'
import type { ActionDocumentMode, ActionNode, CitationStance } from '../../../entities/action/model/types'
import { CitationStanceFilter } from '../../../entities/action/ui/CitationStanceFilter'
import { ExpressionSortFilter, type ExpressionSort } from '../../../entities/action/ui/ExpressionSortFilter'
import { getActiveGraphActivities } from '../../../entities/graph/lib/activity'
import { feedKeys, readFeed } from '../../../entities/action/api/feed'
import { ListSkeleton } from '../../../shared/ui/ListSkeleton'
import { firstLevelPageCache } from '../../../shared/lib/query-cache'
import { GraphContextLink } from '../../../entities/graph/ui/GraphContextLink'
import { searchDiscoveryExpressions } from '../../../features/search-discovery/lib/search'
import { DiscoverySearch } from '../../../features/search-discovery/ui/DiscoverySearch'
import type { Graph } from '../../../entities/graph/model/types'
import type { UserProfile } from '../../../entities/profile/model/types'
import { TabsContent, TabsList, TabsRoot, TabsTrigger } from '../../../shared/ui/tabs/Tabs'
import { ActionPostList } from '../../action-posts/ui/ActionPostList'
import { RecentGraphsAside } from './RecentGraphsAside'
import { CitationList } from '../../citation-list/ui/CitationList'

type Props = {
  actions: ActionNode[]
  graphs: Graph[]
  users: UserProfile[]
  active: boolean
  onOpenNode: (node: ActionNode, mode: ActionDocumentMode) => void
  onOpenGraph: (id: string) => void
  onSearchGraphs?: (keyword: string) => void
  showRecentGraphs?: boolean
  remoteFeed?: boolean
}

/** 跨图发现表达与引用：表达管点（支持按最新／最多引用找高被引），引用管边（态度与观点交锋）。 */
export function Discovery({ actions, graphs, users, active, onOpenNode, onOpenGraph, showRecentGraphs = true, remoteFeed = false }: Props) {
  const [tab, setTab] = useState<'expressions' | 'citations'>('expressions')
  const [query, setQuery] = useState('')
  const [expressionSort, setExpressionSort] = useState<ExpressionSort>('recent')
  const [citationQuery, setCitationQuery] = useState('')
  const [citationStance, setCitationStance] = useState<CitationStance | ''>('')
  const deferredQuery = useDeferredValue(query.trim())
  const deferredCitationQuery = useDeferredValue(citationQuery.trim())

  const { data: feed, isLoading, error, hasNextPage: hasMoreExpressions } = useInfiniteQuery({
    queryKey: feedKeys.feed('expressions', remoteFeed ? deferredQuery : '', '', remoteFeed ? expressionSort : 'recent'),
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
  const { data: citationFeed, isLoading: citationsLoading, error: citationsError, hasNextPage: hasMoreCitations } = useInfiniteQuery({
    queryKey: feedKeys.feed('citations', remoteFeed ? deferredCitationQuery : '', remoteFeed ? citationStance : ''),
    queryFn: ({ pageParam, signal }) => readFeed('citations', pageParam, {
      keyword: deferredCitationQuery || undefined,
      stance: citationStance || undefined,
      signal,
    }),
    initialPageParam: 1,
    getNextPageParam: (lastPage, allPages) => lastPage.hasMore ? allPages.length + 1 : undefined,
    enabled: remoteFeed && active && tab === 'citations',
    ...firstLevelPageCache,
  })

  const feedActions = useMemo(() => [...new Map((feed?.pages ?? []).flatMap((page) => page.actions).map((node) => [node.uuid, node])).values()], [feed?.pages])
  const feedItems = useMemo(() => [...new Map((feed?.pages ?? []).flatMap((page) => page.items).map((node) => [node.uuid, node])).values()], [feed?.pages])
  const feedGraphs = useMemo(() => [...new Map((feed?.pages ?? []).flatMap((page) => page.graphs).map((graph) => [graph.uuid, graph])).values()], [feed?.pages])
  const citationFeedActions = useMemo(() => [...new Map((citationFeed?.pages ?? []).flatMap((page) => page.actions).map((node) => [node.uuid, node])).values()], [citationFeed?.pages])
  const citationFeedItems = useMemo(() => new Set((citationFeed?.pages ?? []).flatMap((page) => page.items).map((node) => node.uuid)), [citationFeed?.pages])
  const citationFeedGraphs = useMemo(() => [...new Map((citationFeed?.pages ?? []).flatMap((page) => page.graphs).map((graph) => [graph.uuid, graph])).values()], [citationFeed?.pages])

  const sourceActions = remoteFeed ? feedActions : actions
  const sourceGraphs = remoteFeed ? feedGraphs : graphs
  const graphsById = useMemo(() => new Map(sourceGraphs.map((graph) => [graph.uuid, graph])), [sourceGraphs])
  const citationActionPool = remoteFeed ? citationFeedActions : actions
  const citationGraphsById = useMemo(() => new Map((remoteFeed ? citationFeedGraphs : sourceGraphs).map((graph) => [graph.uuid, graph])), [remoteFeed, citationFeedGraphs, sourceGraphs])

  const citationReferences = useMemo(() => {
    const scoped = getActionReferences(citationActionPool).filter((reference) => reference.isCitation && (!remoteFeed || citationFeedItems.has(reference.target.uuid)))
    return searchCitationReferences(scoped, deferredCitationQuery, citationStance || undefined)
  }, [citationActionPool, remoteFeed, citationFeedItems, deferredCitationQuery, citationStance])

  const publicActions = useMemo(() => sourceActions.filter((node) => graphsById.has(node.graphUuid)), [sourceActions, graphsById])
  const sourceUsers = useMemo(() => {
    if (!remoteFeed) return users
    const byId = new Map(users.map((user) => [user.uuid, user]))
    for (const node of publicActions) if (node.author && !byId.has(node.author.uuid)) byId.set(node.author.uuid, node.author)
    return [...byId.values()]
  }, [publicActions, remoteFeed, users])
  const citationUsers = useMemo(() => {
    const byId = new Map(sourceUsers.map((user) => [user.uuid, user]))
    for (const node of citationActionPool) if (node.author && !byId.has(node.author.uuid)) byId.set(node.author.uuid, node.author)
    return [...byId.values()]
  }, [citationActionPool, sourceUsers])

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

  const graphActivities = useMemo(() => getActiveGraphActivities(sourceGraphs, publicActions), [sourceGraphs, publicActions])
  const citationContext = (reference: ReturnType<typeof getActionReferences>[number]) => <GraphContextLink id={reference.target.graphUuid} title={citationGraphsById.get(reference.target.graphUuid)?.title} onOpen={onOpenGraph} />
  const context = (node: ActionNode) => <GraphContextLink id={node.graphUuid} title={graphsById.get(node.graphUuid)?.title} onOpen={onOpenGraph} />
  const hasCitationFilter = Boolean(deferredCitationQuery || citationStance)

  return (
    <section>
      <TabsRoot value={tab} onValueChange={(value) => setTab(value as 'expressions' | 'citations')}>
        <div className="sticky top-0 z-20 mt-[23px] flex flex-wrap items-center justify-between gap-x-6 gap-y-2 bg-paper pb-1">
          <TabsList showDivider={false} compact>
            <TabsTrigger value="expressions"><span className="inline-flex items-center gap-1.5"><MessageCircle size={16} />表达</span></TabsTrigger>
            <TabsTrigger value="citations"><span className="inline-flex items-center gap-1.5"><Link2 size={16} />引用</span></TabsTrigger>
          </TabsList>
          {tab === 'expressions' && (
            <div className="flex flex-wrap items-center gap-2.5">
              <ExpressionSortFilter value={expressionSort} onChange={setExpressionSort} />
              <DiscoverySearch label="表达" placeholder="搜索表达标题或正文" value={query} onChange={setQuery} />
            </div>
          )}
          {tab === 'citations' && (
            <div className="flex flex-wrap items-center gap-2.5">
              <CitationStanceFilter value={citationStance} onChange={setCitationStance} />
              <DiscoverySearch label="引用" placeholder="搜索引用观点、源表达标题或内容" value={citationQuery} onChange={setCitationQuery} />
            </div>
          )}
        </div>
        {tab === 'expressions' && deferredQuery && !isLoading && <p className="mt-3 px-1 text-xs leading-5 text-muted">找到 {expressionTotal} 条表达</p>}
        {tab === 'citations' && hasCitationFilter && !citationsLoading && <p className="mt-3 px-1 text-xs leading-5 text-muted">找到 {citationReferences.length} 条引用</p>}
        {tab === 'expressions' && remoteFeed && isLoading && <div className="pt-5"><ListSkeleton rows={3} /></div>}
        {tab === 'expressions' && remoteFeed && error && <p className="mt-4 px-1 text-sm text-coral">{error.message}</p>}
        {tab === 'citations' && remoteFeed && citationsLoading && <div className="pt-5"><ListSkeleton rows={3} /></div>}
        {tab === 'citations' && remoteFeed && citationsError && <p className="mt-4 px-1 text-sm text-coral">{citationsError.message}</p>}
        {(!remoteFeed || !(tab === 'expressions' ? isLoading : citationsLoading)) && <div className={showRecentGraphs ? "mt-1 grid grid-cols-[minmax(0,1fr)_220px] items-start gap-7 max-[800px]:grid-cols-1" : "mt-1 grid grid-cols-1"}>
          <div className="min-w-0">
            <TabsContent value="expressions" keepMounted><ActionPostList key={`${deferredQuery}:${expressionSort}`} nodes={visibleExpressions} actions={publicActions} users={sourceUsers} mode="expression" searchQuery={deferredQuery} infinite={!remoteFeed} showEnd={!remoteFeed || !hasMoreExpressions} active={active && tab === 'expressions'} onExplore={onOpenNode} renderContext={context} /></TabsContent>
            <TabsContent value="citations" keepMounted><CitationList references={citationReferences} users={citationUsers} active={active && tab === 'citations'} infinite={false} searchQuery={deferredCitationQuery} showEnd={!remoteFeed || !hasMoreCitations} onExplore={(reference) => onOpenNode(reference.target, 'expression')} renderContext={citationContext} /></TabsContent>
          </div>
          {showRecentGraphs && <RecentGraphsAside items={graphActivities} active={active} remote={remoteFeed} onOpen={onOpenGraph} />}
        </div>}
      </TabsRoot>
    </section>
  )
}
