import { Link2, MessageCircle } from 'lucide-react'
import { useInfiniteQuery } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { getPublishedExpressions } from '../../../entities/action/lib/published'
import { getActionReferences } from '../../../entities/action/lib/references'
import type { ActionDocumentMode, ActionNode } from '../../../entities/action/model/types'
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
  onSearchGraphs: (keyword: string) => void
  showRecentGraphs?: boolean
  remoteFeed?: boolean
}

/** 跨图发现表达。 */
export function Discovery({ actions, graphs, users, active, onOpenNode, onOpenGraph, onSearchGraphs, showRecentGraphs = true, remoteFeed = false }: Props) {
  const [tab, setTab] = useState<'expressions' | 'citations'>('expressions')
  const { data: feed, isLoading, error, hasNextPage: hasMoreExpressions } = useInfiniteQuery({
    queryKey: feedKeys.feed('expressions'),
    queryFn: ({ pageParam, signal }) => readFeed('expressions', pageParam, signal),
    initialPageParam: 1,
    getNextPageParam: (lastPage, allPages) => lastPage.hasMore ? allPages.length + 1 : undefined,
    enabled: remoteFeed && active && tab === 'expressions',
    ...firstLevelPageCache,
  })
  const { data: citationFeed, isLoading: citationsLoading, error: citationsError, hasNextPage: hasMoreCitations } = useInfiniteQuery({
    queryKey: feedKeys.feed('citations'),
    queryFn: ({ pageParam, signal }) => readFeed('citations', pageParam, signal),
    initialPageParam: 1,
    getNextPageParam: (lastPage, allPages) => lastPage.hasMore ? allPages.length + 1 : undefined,
    enabled: remoteFeed && active && tab === 'citations',
    ...firstLevelPageCache,
  })
  const feedActions = useMemo(() => [...new Map((feed?.pages ?? []).flatMap((page) => page.actions).map((node) => [node.uuid, node])).values()], [feed?.pages])
  const feedGraphs = useMemo(() => [...new Map((feed?.pages ?? []).flatMap((page) => page.graphs).map((graph) => [graph.uuid, graph])).values()], [feed?.pages])
  const citationFeedActions = useMemo(() => [...new Map((citationFeed?.pages ?? []).flatMap((page) => page.actions).map((node) => [node.uuid, node])).values()], [citationFeed?.pages])
  const citationFeedItems = useMemo(() => new Set((citationFeed?.pages ?? []).flatMap((page) => page.items).map((node) => node.uuid)), [citationFeed?.pages])
  const citationFeedGraphs = useMemo(() => [...new Map((citationFeed?.pages ?? []).flatMap((page) => page.graphs).map((graph) => [graph.uuid, graph])).values()], [citationFeed?.pages])
  const sourceActions = remoteFeed ? feedActions : actions
  const sourceGraphs = remoteFeed ? feedGraphs : graphs
  const graphsById = useMemo(() => new Map(sourceGraphs.map((graph) => [graph.uuid, graph])), [sourceGraphs])
  const citationActionPool = remoteFeed ? citationFeedActions : actions
  const citationGraphsById = useMemo(() => new Map((remoteFeed ? citationFeedGraphs : sourceGraphs).map((graph) => [graph.uuid, graph])), [remoteFeed, citationFeedGraphs, sourceGraphs])
  const citationReferences = useMemo(() => getActionReferences(citationActionPool).filter((reference) => reference.isCitation && (!remoteFeed || citationFeedItems.has(reference.target.uuid))), [citationActionPool, remoteFeed, citationFeedItems])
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
  const expressions = useMemo(() => getPublishedExpressions(publicActions), [publicActions])
  const graphActivities = useMemo(() => getActiveGraphActivities(sourceGraphs, publicActions), [sourceGraphs, publicActions])
  const [query, setQuery] = useState('')
  const citationContext = (reference: ReturnType<typeof getActionReferences>[number]) => <GraphContextLink id={reference.target.graphUuid} title={citationGraphsById.get(reference.target.graphUuid)?.title} onOpen={onOpenGraph} />
  const visibleExpressions = useMemo(() => searchDiscoveryExpressions(expressions, publicActions, sourceUsers, query), [expressions, publicActions, sourceUsers, query])
  const context = (node: ActionNode) => <GraphContextLink id={node.graphUuid} title={graphsById.get(node.graphUuid)?.title} onOpen={onOpenGraph} />

  return (
    <section>
      <TabsRoot value={tab} onValueChange={(value) => setTab(value as 'expressions' | 'citations')}>
        <div className="sticky top-0 z-20 mt-[23px] flex flex-wrap items-center justify-between gap-x-6 gap-y-2 bg-paper pb-1">
          <TabsList showDivider={false} compact>
            <TabsTrigger value="expressions"><span className="inline-flex items-center gap-1.5"><MessageCircle size={16} />表达</span></TabsTrigger>
            <TabsTrigger value="citations"><span className="inline-flex items-center gap-1.5"><Link2 size={16} />引用</span></TabsTrigger>
          </TabsList>
          {tab === 'expressions' && <DiscoverySearch label="表达" value={query} onChange={setQuery} />}
        </div>
        {tab === 'expressions' && query && <p className="mt-3 px-1 text-xs leading-5 text-muted">找到 {visibleExpressions.length} 条表达</p>}
        {tab === 'expressions' && remoteFeed && isLoading && <div className="pt-5"><ListSkeleton rows={3} /></div>}
        {tab === 'expressions' && remoteFeed && error && <p className="mt-4 px-1 text-sm text-coral">{error.message}</p>}
        {tab === 'citations' && remoteFeed && citationsLoading && <div className="pt-5"><ListSkeleton rows={3} /></div>}
        {tab === 'citations' && remoteFeed && citationsError && <p className="mt-4 px-1 text-sm text-coral">{citationsError.message}</p>}
        {(!remoteFeed || !(tab === 'expressions' ? isLoading : citationsLoading)) && <div className={showRecentGraphs ? "mt-1 grid grid-cols-[minmax(0,1fr)_220px] items-start gap-7 max-[800px]:grid-cols-1" : "mt-1 grid grid-cols-1"}>
          <div className="min-w-0">
            <TabsContent value="expressions" keepMounted><ActionPostList key={query.trim()} nodes={visibleExpressions} actions={publicActions} users={sourceUsers} mode="expression" searchQuery={query.trim()} infinite={!remoteFeed} showEnd={!remoteFeed || !hasMoreExpressions} active={active && tab === 'expressions'} onExplore={onOpenNode} renderContext={context} /></TabsContent>
            <TabsContent value="citations" keepMounted><CitationList references={citationReferences} users={citationUsers} active={active && tab === 'citations'} infinite={false} showEnd={!remoteFeed || !hasMoreCitations} onExplore={(reference) => onOpenNode(reference.target, 'expression')} renderContext={citationContext} /></TabsContent>
          </div>
          {showRecentGraphs && <RecentGraphsAside items={graphActivities} active={active} remote={remoteFeed} onOpen={onOpenGraph} onSearchAll={onSearchGraphs} />}
        </div>}
      </TabsRoot>
    </section>
  )
}
