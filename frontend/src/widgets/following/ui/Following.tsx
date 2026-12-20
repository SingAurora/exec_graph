import { Lightbulb, Link2, Target, UsersRound, Waypoints } from 'lucide-react'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { ActionNode, ActionDocumentMode } from '../../../entities/expression/model/node-types'
import { getActionReferences } from '../../../entities/expression/lib/references'
import { prioritizeUnread, prioritizeUnreadWithRetained } from '../../../entities/following/lib/prioritize'
import { ExpressionListRow } from '../../../entities/expression/ui/ExpressionListRow'
import { GraphContextLink } from '../../../entities/graph/ui/GraphContextLink'
import { TabsContent, TabsList, TabsRoot, TabsTrigger } from '../../../shared/ui/tabs/Tabs'
import { ListEmptyState } from '../../../shared/ui/empty-state/EmptyState'
import { ListEnd } from '../../../shared/ui/ListEnd'
import { CitationList } from '../../citation-list/ui/CitationList'
import { FollowedDirectory } from './FollowedDirectory'
import { FollowedProblemList } from './FollowedProblemList'
import { MarkReadButton } from './MarkReadButton'
import { ListSkeleton } from '../../../shared/ui/ListSkeleton'
import { HelpPopover } from '../../../shared/ui/help/HelpPopover'
import { firstLevelPageCache, useRefreshOnActivate } from '../../../shared/lib/query-cache'
import { followingKeys, followingTabKeys, readFollowing, readFollowingCitations, readFollowingExpressions, readFollowingGraphs, readFollowingUsers } from '../../../entities/following/api/following'
import { isExpressionNotificationType, readAllNotifications, readNotifications, setNotificationRead } from '../../../entities/notification/api/notifications'
import type { FollowedSources } from '../../../entities/following/model/types'
import type { NotificationPage } from '../../../entities/notification/api/notifications'

type FollowingTab = 'expressions' | 'problems' | 'citations' | 'graphs' | 'users'
const emptyNodeUuids = new Set<string>()
type Props = {
  scope: string
  sources?: FollowedSources
  active: boolean
  initialTab?: FollowingTab
  onOpenGraph: (id: string) => void
  onOpenProblem: (graphUuid: string, problemUuid: string, throughUpdateUuid?: string) => void
  onOpenNode: (node: ActionNode, mode: ActionDocumentMode) => void
  onSetGraphFollow: (id: string, following: boolean) => boolean | Promise<boolean>
  onSetUserFollow: (id: string, following: boolean) => boolean | Promise<boolean>
  onSetProblemFollow?: (id: string, following: boolean) => boolean | Promise<boolean>
}

/** 关注用户、引文图与问题的新观点统一汇聚到「观点」流；他人引用我的观点与关注用户发出的引用汇聚到「引用」流。 */
export function Following({ scope, active, initialTab = 'expressions', sources: sourcesProp, onOpenGraph, onOpenProblem, onOpenNode, onSetGraphFollow, onSetUserFollow, onSetProblemFollow }: Props) {
  const [tab, setTab] = useState<FollowingTab>(initialTab)
  const client = useQueryClient()
  const scrollPositions = useRef<Partial<Record<FollowingTab, number>>>({})
  const contentRef = useRef<HTMLDivElement>(null)
  const [retainedOrder, setRetainedOrder] = useState<{
    scope: string
    tab: FollowingTab
    expressionNodeUuids: Set<string>
    citationNodeUuids: Set<string>
  }>(() => ({ scope, tab: initialTab, expressionNodeUuids: new Set(), citationNodeUuids: new Set() }))

  const sources = useQuery({ queryKey: followingKeys.sources(scope), queryFn: ({ signal }) => readFollowing(signal), enabled: active && !sourcesProp, ...firstLevelPageCache })
  const expressions = useQuery({ queryKey: followingTabKeys.expressions(scope), queryFn: ({ signal }) => readFollowingExpressions(signal), enabled: active && tab === 'expressions', ...firstLevelPageCache })
  const citations = useQuery({ queryKey: followingTabKeys.citations(scope), queryFn: ({ signal }) => readFollowingCitations(signal), enabled: active && tab === 'citations', ...firstLevelPageCache })
  const graphsQuery = useQuery({ queryKey: followingTabKeys.graphs(scope), queryFn: ({ signal }) => readFollowingGraphs(signal), enabled: active && tab === 'graphs', ...firstLevelPageCache })
  const usersQuery = useQuery({ queryKey: followingTabKeys.users(scope), queryFn: ({ signal }) => readFollowingUsers(signal), enabled: active && tab === 'users', ...firstLevelPageCache })
  const notificationKey = ['notifications', 'unread'] as const
  const notificationQuery = useQuery({ queryKey: notificationKey, queryFn: ({ signal }) => readNotifications('unread', 1, signal), enabled: active, ...firstLevelPageCache })

  useRefreshOnActivate(active, (client) => {
    void client.invalidateQueries({ queryKey: ['following'] })
    void client.invalidateQueries({ queryKey: ['notifications', 'unread'] })
  })
  const notifications = useMemo(() => notificationQuery.data?.items ?? [], [notificationQuery.data?.items])
  const unreadExpression = notificationQuery.data?.unreadExpressionCount ?? 0
  const unreadCitation = notificationQuery.data?.unreadCitationCount ?? 0
  const unreadExpressionNodes = useMemo(
    () => new Set(notifications.flatMap((item) => isExpressionNotificationType(item.type) && item.nodeUuid ? [item.nodeUuid] : [])),
    [notifications],
  )
  const unreadCitationKeys = useMemo(
    () => new Set(notifications.flatMap((item) => {
      if (item.type !== 'citation_created' || !item.nodeUuid) return []
      return item.sourceNodeUuid ? [`${item.nodeUuid}:${item.sourceNodeUuid}`] : [item.nodeUuid]
    })),
    [notifications],
  )

  const source = sourcesProp ?? sources.data ?? { userUuids: [], graphUuids: [], problemUuids: [], users: [] }
  const followedUsers = useMemo(() => [...new Map([...source.users, ...(usersQuery.data?.items ?? [])].map((user) => [user.uuid, user])).values()], [source.users, usersQuery.data?.items])

  const retainedExpressionNodes = active && retainedOrder.scope === scope && retainedOrder.tab === tab
    ? retainedOrder.expressionNodeUuids : emptyNodeUuids
  const retainedCitationNodes = active && retainedOrder.scope === scope && retainedOrder.tab === tab
    ? retainedOrder.citationNodeUuids : emptyNodeUuids

  const expressionActions = useMemo(() => expressions.data?.actions ?? [], [expressions.data?.actions])
  const expressionById = useMemo(() => new Map((expressions.data?.expressions ?? []).map((expr) => [expr.uuid, expr])), [expressions.data?.expressions])
  const expressionGraphsById = useMemo(() => new Map((expressions.data?.graphs ?? []).map((graph) => [graph.uuid, graph])), [expressions.data?.graphs])
  const expressionNodes = useMemo(() => expressions.data?.items ?? [], [expressions.data?.items])
  const visibleExpressionNodes = useMemo(() => prioritizeUnread(
    expressionNodes,
    (node) => unreadExpressionNodes.has(node.uuid) || retainedExpressionNodes.has(node.uuid),
  ), [expressionNodes, unreadExpressionNodes, retainedExpressionNodes])
  const citationActions = useMemo(() => citations.data?.actions ?? [], [citations.data?.actions])
  const citationGraphsById = useMemo(() => new Map((citations.data?.graphs ?? []).map((graph) => [graph.uuid, graph])), [citations.data?.graphs])
  const citationTargets = useMemo(() => new Set((citations.data?.items ?? []).map((item) => item.uuid)), [citations.data?.items])
  const rawCitationReferences = useMemo(
    () => citations.data?.references ?? getActionReferences(citationActions).filter((reference) => reference.isCitation && citationTargets.has(reference.target.uuid)),
    [citations.data?.references, citationActions, citationTargets],
  )
  const citationReferences = useMemo(() => prioritizeUnreadWithRetained(
    rawCitationReferences,
    (reference) => unreadCitationKeys.has(`${reference.target.uuid}:${reference.source.uuid}`) || unreadCitationKeys.has(reference.target.uuid),
    (reference) => retainedCitationNodes.has(`${reference.target.uuid}:${reference.source.uuid}`) || retainedCitationNodes.has(reference.target.uuid),
    (reference) => Date.parse(reference.createdAt ?? reference.target.createdAt) || 0,
  ), [rawCitationReferences, unreadCitationKeys, retainedCitationNodes])
  const displayUsers = useMemo(() => {
    const byId = new Map(followedUsers.map((user) => [user.uuid, user]))
    for (const node of [...expressionActions, ...citationActions]) if (node.author && !byId.has(node.author.uuid)) byId.set(node.author.uuid, node.author)
    return [...byId.values()]
  }, [expressionActions, citationActions, followedUsers])


  useLayoutEffect(() => {
    if (!active) return
    const frame = requestAnimationFrame(() => {
      if (contentRef.current) contentRef.current.scrollTop = scrollPositions.current[tab] ?? 0
    })
    return () => cancelAnimationFrame(frame)
  }, [tab, active])
  const switchTab = (next: FollowingTab) => {
    if (next === tab) return
    if (contentRef.current) scrollPositions.current[tab] = contentRef.current.scrollTop
    setRetainedOrder({ scope, tab: next, expressionNodeUuids: new Set(), citationNodeUuids: new Set() })
    setTab(next)
  }

  useEffect(() => {
    if (active) return
    if (retainedOrder.expressionNodeUuids.size === 0 && retainedOrder.citationNodeUuids.size === 0) return
    setRetainedOrder({ scope, tab, expressionNodeUuids: new Set(), citationNodeUuids: new Set() })
  }, [active, retainedOrder.citationNodeUuids.size, retainedOrder.expressionNodeUuids.size, scope, tab])

  const citationContext = (reference: ReturnType<typeof getActionReferences>[number]) => <GraphContextLink id={reference.target.graphUuid} title={citationGraphsById.get(reference.target.graphUuid)?.title} onOpen={onOpenGraph} />

  const removeUnread = (predicate: (item: NotificationPage['items'][number]) => boolean) => {
    const previous = client.getQueryData<NotificationPage>(notificationKey)
    if (!previous) return { previous }
    const removed = previous.items.filter(predicate)
    const expressionRemoved = removed.filter((item) => isExpressionNotificationType(item.type)).length
    const citationRemoved = removed.filter((item) => item.type === 'citation_created').length
    client.setQueryData<NotificationPage>(notificationKey, {
      ...previous,
      items: previous.items.filter((item) => !predicate(item)),
      unreadCount: Math.max(0, previous.unreadCount - removed.length),
      unreadExpressionCount: Math.max(0, previous.unreadExpressionCount - expressionRemoved),
      unreadCitationCount: Math.max(0, previous.unreadCitationCount - citationRemoved),
    })
    return { previous }
  }
  const markRead = useMutation({
    mutationFn: (uuid: string) => setNotificationRead(uuid, true),
    onMutate: (uuid) => removeUnread((item) => item.uuid === uuid),
    onError: (_error, _uuid, context) => { if (context?.previous) client.setQueryData(notificationKey, context.previous) },
    onSuccess: () => client.invalidateQueries({ queryKey: followingTabKeys.problems(scope) }),
    onSettled: () => client.invalidateQueries({ queryKey: notificationKey }),
  })
  const readAll = useMutation({
    mutationFn: (type: 'expression_published' | 'citation_created') => readAllNotifications(type),
    onMutate: (type) => removeUnread((item) => (
      type === 'expression_published' ? isExpressionNotificationType(item.type) : item.type === type
    )),
    onError: (_error, _type, context) => { if (context?.previous) client.setQueryData(notificationKey, context.previous) },
    onSuccess: (_data, type) => {
      if (type === 'expression_published') void client.invalidateQueries({ queryKey: followingTabKeys.problems(scope) })
    },
    onSettled: () => client.invalidateQueries({ queryKey: notificationKey }),
  })
  const retainOrderNodes = (type: 'expression_published' | 'citation_created', nodeUuids: string[]) => {
    if (nodeUuids.length === 0) return
    setRetainedOrder((current) => {
      const base = current.scope === scope && current.tab === tab
        ? current
        : { scope, tab, expressionNodeUuids: new Set<string>(), citationNodeUuids: new Set<string>() }
      if (type === 'expression_published') {
        const next = new Set(base.expressionNodeUuids)
        for (const uuid of nodeUuids) next.add(uuid)
        return { ...base, expressionNodeUuids: next }
      }
      const next = new Set(base.citationNodeUuids)
      for (const uuid of nodeUuids) next.add(uuid)
      return { ...base, citationNodeUuids: next }
    })
  }
  const currentNotificationType = tab === 'expressions' ? 'expression_published' : tab === 'citations' ? 'citation_created' : undefined
  const currentUnread = currentNotificationType === 'expression_published' ? unreadExpression : currentNotificationType === 'citation_created' ? unreadCitation : 0
  const findUnreadExpressionNotification = (node: ActionNode) =>
    notifications.find((notification) => isExpressionNotificationType(notification.type) && notification.nodeUuid === node.uuid)
  const findUnreadCitationNotification = (reference: ReturnType<typeof getActionReferences>[number]) =>
    notifications.find((notification) => (
      notification.type === 'citation_created'
      && notification.nodeUuid === reference.target.uuid
      && (!notification.sourceNodeUuid || notification.sourceNodeUuid === reference.source.uuid)
    ))
  const markCitationRead = (reference: ReturnType<typeof getActionReferences>[number], retainOrder = false) => {
    const item = findUnreadCitationNotification(reference)
    if (!item?.nodeUuid) return
    const key = item.sourceNodeUuid ? `${item.nodeUuid}:${item.sourceNodeUuid}` : item.nodeUuid
    if (retainOrder) retainOrderNodes('citation_created', [key])
    markRead.mutate(item.uuid)
  }
  const markNodeRead = (node: ActionNode, retainOrder = false) => {
    const item = findUnreadExpressionNotification(node)
    if (!item?.nodeUuid) return
    if (retainOrder) retainOrderNodes('expression_published', [item.nodeUuid])
    markRead.mutate(item.uuid)
  }
  const handleReadAll = () => {
    if (!currentNotificationType) return
    const uuids = currentNotificationType === 'expression_published'
      ? notifications.flatMap((item) => isExpressionNotificationType(item.type) && item.nodeUuid ? [item.nodeUuid] : [])
      : notifications.flatMap((item) => {
        if (item.type !== 'citation_created' || !item.nodeUuid) return []
        return item.sourceNodeUuid ? [`${item.nodeUuid}:${item.sourceNodeUuid}`] : [item.nodeUuid]
      })
    retainOrderNodes(currentNotificationType, uuids)
    readAll.mutate(currentNotificationType)
  }
  const renderExpressionTrailing = (node: ActionNode) => findUnreadExpressionNotification(node)
    ? <MarkReadButton onMarkRead={() => markNodeRead(node, true)} />
    : null
  const renderCitationTrailing = (reference: ReturnType<typeof getActionReferences>[number]) => findUnreadCitationNotification(reference)
    ? <MarkReadButton onMarkRead={() => markCitationRead(reference, true)} />
    : null
  const loading = (state: { isLoading: boolean; isError: boolean; error: unknown; refetch: () => unknown }) => state.isLoading
    ? <ListSkeleton rows={4} />
    : state.isError ? (
      <div className="empty-state">
        <p>{(state.error as Error)?.message ?? '加载失败'}</p>
        <button type="button" className="quiet-button" onClick={() => { void state.refetch() }}>重试</button>
      </div>
    ) : null

  return (
    <section className="flex min-h-0 flex-1 flex-col overflow-y-clip max-[800px]:h-auto max-[800px]:overflow-visible">
      <TabsRoot
        value={tab}
        onValueChange={(value) => switchTab(value as FollowingTab)}
        className="flex min-h-0 flex-1 flex-col overflow-y-clip max-[800px]:overflow-visible"
      >
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 bg-paper pt-[23px] pb-1.5">
          <TabsList showDivider={false} compact>
            <TabsTrigger value="expressions"><span className="inline-flex items-center gap-1.5"><Lightbulb size={16} />观点{unreadExpression > 0 && <span className="rounded-full bg-coral/12 px-1.5 text-[10px] font-medium tabular-nums text-coral">{unreadExpression}</span>}</span></TabsTrigger>
            <TabsTrigger value="citations"><span className="inline-flex items-center gap-1.5"><Link2 size={16} />引用{unreadCitation > 0 && <span className="rounded-full bg-coral/12 px-1.5 text-[10px] font-medium tabular-nums text-coral">{unreadCitation}</span>}</span></TabsTrigger>
            <TabsTrigger value="problems" className="ml-5"><span className="inline-flex items-center gap-1.5"><Target size={16} />问题<span className="ml-0.5 text-xs tabular-nums text-muted">{source.problemUuids.length}</span></span></TabsTrigger>
            <TabsTrigger value="users"><span className="inline-flex items-center gap-1.5"><UsersRound size={16} />用户<span className="ml-0.5 text-xs tabular-nums text-muted">{source.userUuids.length}</span></span></TabsTrigger>
            <TabsTrigger value="graphs"><span className="inline-flex items-center gap-1.5"><Waypoints size={16} />引文图<span className="ml-0.5 text-xs tabular-nums text-muted">{source.graphUuids.length}</span></span></TabsTrigger>
          </TabsList>
          <div className="ml-auto flex shrink-0 items-center gap-1">
            {currentNotificationType && <button className="text-button text-xs" type="button" disabled={readAll.isPending || !currentUnread} onClick={handleReadAll}>全部已读</button>}
            <HelpPopover name="following-sources" />
          </div>
        </div>
        <div ref={contentRef} className="min-h-0 flex-1 overflow-y-auto overscroll-contain list-scroll max-[800px]:mr-0 max-[800px]:overflow-visible max-[800px]:pr-0">
      <TabsContent value="expressions" keepMounted className="pt-2">
        {loading(expressions) ?? (visibleExpressionNodes.length > 0 ? (
          <div>
            <div className="divide-y divide-line/60">
              {visibleExpressionNodes.map((node) => {
                const raw = expressionById.get(node.uuid)
                const graphTitle = raw?.graphTitle ?? expressionGraphsById.get(node.graphUuid)?.title
                const expressionView = raw ?? {
                  uuid: node.uuid,
                  graphUuid: node.graphUuid,
                  graphTitle,
                  authorUuid: node.authorUuid,
                  author: node.author ? { uuid: node.author.uuid, name: node.author.name, avatar: node.author.avatar } : undefined,
                  title: node.expressionTitle ?? '',
                  markdown: node.expressionMarkdown ?? node.markdown,
                  model: '',
                  evidenceCount: 0,
                  citationCount: node.citationCount ?? 0,
                  version: 1,
                  problem: node.problem,
                  createdAt: node.createdAt,
                  updatedAt: node.createdAt,
                }
                return (
                  <ExpressionListRow
                    key={node.uuid}
                    expression={graphTitle && !expressionView.graphTitle ? { ...expressionView, graphTitle } : expressionView}
                    showMetrics={false}
                    unread={unreadExpressionNodes.has(node.uuid)}
                    trailing={renderExpressionTrailing(node)}
                    onOpen={() => {
                      markNodeRead(node)
                      onOpenNode(node, 'expression')
                    }}
                    onOpenGraph={onOpenGraph}
                  />
                )
              })}
            </div>
            <ListEnd hasMore={false} className="py-7" />
          </div>
        ) : (
          <ListEmptyState />
        ))}
      </TabsContent>
      <TabsContent value="problems" keepMounted className="pt-2"><FollowedProblemList scope={scope} active={active && tab === 'problems'} followingProblemUuids={source.problemUuids} onOpenGraph={onOpenGraph} onOpenProblem={onOpenProblem} onSetProblemFollow={onSetProblemFollow} /></TabsContent>
      <TabsContent value="citations" keepMounted className="pt-2">{loading(citations) ?? <CitationList references={citationReferences} users={displayUsers} active={active && tab === 'citations'} infinite={false} showEnd unreadTargetUuids={unreadCitationKeys} highlightCitedUserUuid={scope} onExplore={(reference) => { markCitationRead(reference); onOpenNode(reference.target, 'expression') }} onOpenSource={(reference) => { markCitationRead(reference); onOpenNode(reference.source, 'expression') }} renderContext={citationContext} renderTrailing={renderCitationTrailing} />}</TabsContent>
      <TabsContent value="graphs" keepMounted className="pt-2">{loading(graphsQuery) ?? <FollowedDirectory kind="graphs" graphs={graphsQuery.data?.items ?? []} users={followedUsers} actions={expressionActions} onOpenGraph={onOpenGraph} onSetGraphFollow={onSetGraphFollow} onSetUserFollow={onSetUserFollow} followingGraphUuids={source.graphUuids} followingUserUuids={source.userUuids} />}</TabsContent>
      <TabsContent value="users" keepMounted className="pt-2">{loading(usersQuery) ?? <FollowedDirectory kind="users" graphs={graphsQuery.data?.items ?? []} users={followedUsers} actions={expressionActions} onOpenGraph={onOpenGraph} onSetGraphFollow={onSetGraphFollow} onSetUserFollow={onSetUserFollow} followingGraphUuids={source.graphUuids} followingUserUuids={source.userUuids} />}</TabsContent>
      </div>
      </TabsRoot>
    </section>
  )
}
