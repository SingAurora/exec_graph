import { Bookmark, Link2, MessageCircle, UsersRound } from 'lucide-react'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { ActionNode, ActionDocumentMode } from '../../../entities/action/model/types'
import { getActionExpression } from '../../../entities/action/lib/expressions'
import { getActionReferences } from '../../../entities/action/lib/references'
import { prioritizeUnreadNewestFirst } from '../../../entities/following/lib/prioritize'
import type { Graph } from '../../../entities/graph/model/types'
import { GraphContextLink } from '../../../entities/graph/ui/GraphContextLink'
import { TabsContent, TabsList, TabsRoot, TabsTrigger } from '../../../shared/ui/tabs/Tabs'
import { ActionPostList } from '../../action-posts/ui/ActionPostList'
import { CitationList } from '../../citation-list/ui/CitationList'
import { FollowButton } from '../../../features/follow/ui/FollowButton'
import { FollowedDirectory } from './FollowedDirectory'
import { ListSkeleton } from '../../../shared/ui/ListSkeleton'
import { firstLevelPageCache } from '../../../shared/lib/query-cache'
import { followingKeys, followingTabKeys, readFollowing, readFollowingCitations, readFollowingExpressions, readFollowingGraphs, readFollowingUsers } from '../../../entities/following/api/following'
import { readAllNotifications, readNotifications, setNotificationRead } from '../../../entities/notification/api/notifications'
import type { FollowedSources } from '../../../entities/following/model/types'

type FollowingTab = 'expressions' | 'citations' | 'graphs' | 'users'
type Props = {
  scope: string
  sources?: FollowedSources
  active: boolean
  initialTab?: FollowingTab
  onOpenGraph: (id: string) => void
  onOpenNode: (node: ActionNode, mode: ActionDocumentMode) => void
  onSetGraphFollow: (id: string, following: boolean) => boolean | Promise<boolean>
  onSetUserFollow: (id: string, following: boolean) => boolean | Promise<boolean>
}

/** 关注图带来新表达，关注用户带来新引用。 */
export function Following({ scope, active, initialTab = 'expressions', sources: sourcesProp, onOpenGraph, onOpenNode, onSetGraphFollow, onSetUserFollow }: Props) {
  const [tab, setTab] = useState<FollowingTab>(initialTab)
  const client = useQueryClient()
  const scrollPositions = useRef<Partial<Record<FollowingTab, number>>>({})
  const contentRef = useRef<HTMLDivElement>(null)
  const previousTab = useRef<FollowingTab>(initialTab)

  const sources = useQuery({ queryKey: followingKeys.sources(scope), queryFn: ({ signal }) => readFollowing(signal), enabled: active && !sourcesProp, ...firstLevelPageCache })
  const expressions = useQuery({ queryKey: followingTabKeys.expressions(scope), queryFn: ({ signal }) => readFollowingExpressions(signal), enabled: active && tab === 'expressions', ...firstLevelPageCache })
  const citations = useQuery({ queryKey: followingTabKeys.citations(scope), queryFn: ({ signal }) => readFollowingCitations(signal), enabled: active && tab === 'citations', ...firstLevelPageCache })
  const graphsQuery = useQuery({ queryKey: followingTabKeys.graphs(scope), queryFn: ({ signal }) => readFollowingGraphs(signal), enabled: active && tab === 'graphs', ...firstLevelPageCache })
  const usersQuery = useQuery({ queryKey: followingTabKeys.users(scope), queryFn: ({ signal }) => readFollowingUsers(signal), enabled: active && tab === 'users', ...firstLevelPageCache })
  const notificationQuery = useQuery({ queryKey: ['notifications', 'unread'], queryFn: ({ signal }) => readNotifications('unread', 1, signal), enabled: active })
  const notifications = useMemo(() => notificationQuery.data?.items ?? [], [notificationQuery.data?.items])
  const unreadExpression = notificationQuery.data?.unreadExpressionCount ?? 0
  const unreadCitation = notificationQuery.data?.unreadCitationCount ?? 0
  const unreadExpressionNodes = useMemo(() => new Set(notifications.filter((item) => item.type === 'expression_published').map((item) => item.nodeUuid)), [notifications])
  const unreadCitationNodes = useMemo(() => new Set(notifications.filter((item) => item.type === 'citation_created').map((item) => item.nodeUuid)), [notifications])

  const source = sourcesProp ?? sources.data ?? { userUuids: [], graphUuids: [], users: [] }
  const followedUsers = useMemo(() => [...new Map([...source.users, ...(usersQuery.data?.items ?? [])].map((user) => [user.uuid, user])).values()], [source.users, usersQuery.data?.items])

  const expressionActions = useMemo(() => expressions.data?.actions ?? [], [expressions.data?.actions])
  const expressionNodes = useMemo(() => expressions.data?.items ?? [], [expressions.data?.items])
  const visibleExpressionNodes = useMemo(() => prioritizeUnreadNewestFirst(expressionNodes, (node) => unreadExpressionNodes.has(getActionExpression(expressionActions, node.uuid).sourceNode?.uuid ?? node.uuid), (node) => Date.parse(node.createdAt) || 0), [expressionNodes, expressionActions, unreadExpressionNodes])
  const citationActions = useMemo(() => citations.data?.actions ?? [], [citations.data?.actions])
  const citationTargets = useMemo(() => new Set((citations.data?.items ?? []).map((item) => item.uuid)), [citations.data?.items])
  const citationReferences = useMemo(() => prioritizeUnreadNewestFirst(getActionReferences(citationActions).filter((reference) => reference.isCitation && citationTargets.has(reference.target.uuid)), (reference) => unreadCitationNodes.has(reference.target.uuid), (reference) => Date.parse(reference.target.createdAt) || 0), [citationActions, citationTargets, unreadCitationNodes])
  const displayUsers = useMemo(() => {
    const byId = new Map(followedUsers.map((user) => [user.uuid, user]))
    for (const node of [...expressionActions, ...citationActions]) if (node.author && !byId.has(node.author.uuid)) byId.set(node.author.uuid, node.author)
    return [...byId.values()]
  }, [expressionActions, citationActions, followedUsers])

  const activeGraphs = useMemo<Graph[]>(() => tab === 'graphs' ? graphsQuery.data?.items ?? [] : [...(expressions.data?.graphs ?? []), ...(citations.data?.graphs ?? [])], [tab, graphsQuery.data?.items, expressions.data?.graphs, citations.data?.graphs])
  const graphsById = useMemo(() => new Map(activeGraphs.map((graph) => [graph.uuid, graph])), [activeGraphs])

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
    setTab(next)
    // 列表内容在目标栏目真正激活后刷新；关注操作本身不触发这里。
  }

  useEffect(() => {
    if (!active || previousTab.current === tab) return
    previousTab.current = tab
    const key = tab === 'expressions' ? followingTabKeys.expressions(scope)
      : tab === 'citations' ? followingTabKeys.citations(scope)
        : tab === 'graphs' ? followingTabKeys.graphs(scope) : followingTabKeys.users(scope)
    void client.refetchQueries({ queryKey: key, exact: true })
  }, [active, client, scope, tab])

  const graphTrailing = (node: ActionNode) => {
    const graph = graphsById.get(node.graphUuid)
    if (!graph) return null
    return <div className="flex max-w-[280px] items-center justify-end gap-2"><GraphContextLink id={graph.uuid} title={graph.title} onOpen={onOpenGraph} /><FollowButton kind="graph" name={graph.title} following={source.graphUuids.includes(graph.uuid)} onChange={(next) => onSetGraphFollow(graph.uuid, next)} /></div>
  }
  const userTrailing = (reference: ReturnType<typeof getActionReferences>[number]) => {
    const user = displayUsers.find((item) => item.uuid === reference.target.authorUuid)
    return <div className="flex max-w-[220px] items-center justify-end gap-2"><span className="truncate text-xs text-muted">{user?.name ?? reference.target.authorUuid}</span><FollowButton kind="user" name={user?.name ?? reference.target.authorUuid} following={source.userUuids.includes(reference.target.authorUuid)} onChange={(next) => onSetUserFollow(reference.target.authorUuid, next)} /></div>
  }

  const markRead = useMutation({ mutationFn: (uuid: string) => setNotificationRead(uuid, true), onSuccess: () => client.invalidateQueries({ queryKey: ['notifications'] }) })
  const readAll = useMutation({ mutationFn: readAllNotifications, onSuccess: () => client.invalidateQueries({ queryKey: ['notifications'] }) })
  const markCitationRead = (reference: ReturnType<typeof getActionReferences>[number]) => {
    const item = notifications.find((notification) => notification.type === 'citation_created' && notification.nodeUuid === reference.target.uuid)
    if (item) markRead.mutate(item.uuid)
  }
  const markNodeRead = (node: ActionNode) => {
    const source = getActionExpression(expressionActions, node.uuid).sourceNode?.uuid ?? node.uuid
    const item = notifications.find((notification) => notification.type === 'expression_published' && notification.nodeUuid === source)
    if (item) markRead.mutate(item.uuid)
  }
  const loading = (state: { isLoading: boolean; isError: boolean; error: unknown }) => state.isLoading
    ? <ListSkeleton rows={4} />
    : state.isError ? <p className="empty-state">{(state.error as Error)?.message ?? '加载失败'}</p> : null

  return (
    <section className="h-[calc(100dvh-176px)] min-h-[420px] max-[800px]:h-auto max-[800px]:min-h-0">
      <TabsRoot value={tab} onValueChange={(value) => switchTab(value as FollowingTab)} className="flex h-full min-h-0 flex-col">
      <div className="mt-[23px] flex shrink-0 flex-wrap items-center justify-between gap-2 bg-paper">
        <TabsList showDivider={false} compact>
          <TabsTrigger value="expressions"><span className="inline-flex items-center gap-1.5"><MessageCircle size={16} />表达{unreadExpression > 0 && <span className="rounded-full bg-signal-soft px-1.5 text-[10px] tabular-nums text-signal">{unreadExpression}</span>}</span></TabsTrigger>
          <TabsTrigger value="graphs"><span className="inline-flex items-center gap-1.5"><Bookmark size={16} />图<span className="ml-0.5 text-xs tabular-nums text-muted">{source.graphUuids.length}</span></span></TabsTrigger>
          <TabsTrigger value="citations" className="ml-5"><span className="inline-flex items-center gap-1.5"><Link2 size={16} />引用{unreadCitation > 0 && <span className="rounded-full bg-signal-soft px-1.5 text-[10px] tabular-nums text-signal">{unreadCitation}</span>}</span></TabsTrigger>
          <TabsTrigger value="users"><span className="inline-flex items-center gap-1.5"><UsersRound size={16} />用户<span className="ml-0.5 text-xs tabular-nums text-muted">{source.userUuids.length}</span></span></TabsTrigger>
        </TabsList>
        <button className="text-button text-xs" type="button" disabled={readAll.isPending || (!unreadExpression && !unreadCitation)} onClick={() => readAll.mutate()}>全部已读</button>
      </div>
      <div ref={contentRef} className="min-h-0 flex-1 overflow-y-auto overscroll-contain pr-2 max-[800px]:overflow-visible">
      <TabsContent value="expressions" keepMounted className="pt-2">{loading(expressions) ?? <ActionPostList nodes={visibleExpressionNodes} actions={expressionActions} users={displayUsers} mode="expression" infinite={false} showEnd active={active && tab === 'expressions'} unreadNodeUuids={unreadExpressionNodes} onExplore={(node, mode) => { markNodeRead(node); onOpenNode(node, mode) }} renderTrailing={graphTrailing} />}</TabsContent>
      <TabsContent value="citations" keepMounted className="pt-2">{loading(citations) ?? <CitationList references={citationReferences} users={displayUsers} active={active && tab === 'citations'} infinite={false} showEnd unreadTargetUuids={unreadCitationNodes} onExplore={(reference) => { markCitationRead(reference); onOpenNode(reference.target, 'expression') }} renderTrailing={userTrailing} />}</TabsContent>
      <TabsContent value="graphs" keepMounted>{loading(graphsQuery) ?? <FollowedDirectory kind="graphs" graphs={graphsQuery.data?.items ?? []} users={followedUsers} actions={expressionActions} onOpenGraph={onOpenGraph} onSetGraphFollow={onSetGraphFollow} onSetUserFollow={onSetUserFollow} followingGraphUuids={source.graphUuids} followingUserUuids={source.userUuids} />}</TabsContent>
      <TabsContent value="users" keepMounted>{loading(usersQuery) ?? <FollowedDirectory kind="users" graphs={graphsQuery.data?.items ?? []} users={followedUsers} actions={expressionActions} onOpenGraph={onOpenGraph} onSetGraphFollow={onSetGraphFollow} onSetUserFollow={onSetUserFollow} followingGraphUuids={source.graphUuids} followingUserUuids={source.userUuids} />}</TabsContent>
      </div>
      </TabsRoot>
    </section>
  )
}
