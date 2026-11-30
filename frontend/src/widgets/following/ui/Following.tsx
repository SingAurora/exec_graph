import { Bookmark, MessageCircle, UsersRound } from 'lucide-react'
import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { ActionNode, ActionDocumentMode } from '../../../entities/action/model/types'
import { getActionExpression } from '../../../entities/action/lib/expressions'
import { prioritizeUnread } from '../../../entities/following/lib/prioritize'
import type { Graph } from '../../../entities/graph/model/types'
import { GraphContextLink } from '../../../entities/graph/ui/GraphContextLink'
import { TabsContent, TabsList, TabsRoot, TabsTrigger } from '../../../shared/ui/tabs/Tabs'
import { ActionPostList } from '../../action-posts/ui/ActionPostList'
import { FollowedDirectory } from './FollowedDirectory'
import { ListSkeleton } from '../../../shared/ui/ListSkeleton'
import { firstLevelPageCache } from '../../../shared/lib/query-cache'
import { followingKeys, followingTabKeys, readFollowing, readFollowingExpressions, readFollowingGraphs, readFollowingUsers } from '../../../entities/following/api/following'
import { readAllNotifications, readNotifications, setNotificationRead } from '../../../entities/notification/api/notifications'
import type { FollowedSources } from '../../../entities/following/model/types'

type FollowingTab = 'expressions' | 'graphs' | 'users'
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

/** 关注页按 Tab 懒加载：每个栏目只在自己激活时请求对应资源。 */
export function Following({ scope, active, initialTab = 'expressions', sources: sourcesProp, onOpenGraph, onOpenNode, onSetGraphFollow, onSetUserFollow }: Props) {
  const [tab, setTab] = useState<FollowingTab>(initialTab)
  const scrollPositions = useRef<Partial<Record<FollowingTab, number>>>({})
  const pendingScroll = useRef<number | undefined>(undefined)

  const sources = useQuery({ queryKey: followingKeys.sources(scope), queryFn: ({ signal }) => readFollowing(signal), enabled: active && !sourcesProp, ...firstLevelPageCache })
  const expressions = useQuery({ queryKey: followingTabKeys.expressions(scope), queryFn: ({ signal }) => readFollowingExpressions(signal), enabled: active && tab === 'expressions', ...firstLevelPageCache })
  const graphsQuery = useQuery({ queryKey: followingTabKeys.graphs(scope), queryFn: ({ signal }) => readFollowingGraphs(signal), enabled: active && tab === 'graphs', ...firstLevelPageCache })
  const usersQuery = useQuery({ queryKey: followingTabKeys.users(scope), queryFn: ({ signal }) => readFollowingUsers(signal), enabled: active && tab === 'users', ...firstLevelPageCache })
  const notificationQuery = useQuery({ queryKey: ['notifications', 'unread'], queryFn: ({ signal }) => readNotifications('unread', 1, signal), enabled: active })
  const notifications = useMemo(() => notificationQuery.data?.items ?? [], [notificationQuery.data?.items])
  const unreadExpression = notificationQuery.data?.unreadExpressionCount ?? 0
  const unreadExpressionNodes = useMemo(() => new Set(notifications.filter((item) => item.type === 'expression_published').map((item) => item.nodeUuid)), [notifications])

  const source = sourcesProp ?? sources.data ?? { userUuids: [], graphUuids: [], users: [] }
  const followedUsers = useMemo(() => [...new Map([...source.users, ...(usersQuery.data?.items ?? [])].map((user) => [user.uuid, user])).values()], [source.users, usersQuery.data?.items])

  const expressionActions = useMemo(() => expressions.data?.actions ?? [], [expressions.data?.actions])
  const expressionNodes = useMemo(() => expressions.data?.items ?? [], [expressions.data?.items])
  const visibleExpressionNodes = useMemo(() => prioritizeUnread(expressionNodes, (node) => unreadExpressionNodes.has(getActionExpression(expressionActions, node.uuid).sourceNode?.uuid ?? node.uuid)), [expressionNodes, expressionActions, unreadExpressionNodes])
  const displayUsers = useMemo(() => {
    const byId = new Map(followedUsers.map((user) => [user.uuid, user]))
    for (const node of expressionActions) if (node.author && !byId.has(node.author.uuid)) byId.set(node.author.uuid, node.author)
    return [...byId.values()]
  }, [expressionActions, followedUsers])

  const activeGraphs = useMemo<Graph[]>(() => tab === 'graphs' ? graphsQuery.data?.items ?? [] : expressions.data?.graphs ?? [], [tab, graphsQuery.data?.items, expressions.data?.graphs])
  const graphsById = useMemo(() => new Map(activeGraphs.map((graph) => [graph.uuid, graph])), [activeGraphs])

  useLayoutEffect(() => {
    if (!active || pendingScroll.current === undefined) return
    const top = pendingScroll.current
    pendingScroll.current = undefined
    const frame = requestAnimationFrame(() => window.scrollTo({ top, behavior: 'instant' }))
    return () => cancelAnimationFrame(frame)
  }, [tab, active])
  const switchTab = (next: FollowingTab) => {
    if (next === tab) return
    scrollPositions.current[tab] = window.scrollY
    pendingScroll.current = scrollPositions.current[next] ?? 0
    setTab(next)
  }

  const context = (node: ActionNode) => <GraphContextLink id={node.graphUuid} title={graphsById.get(node.graphUuid)?.title} onOpen={onOpenGraph} />
  const client = useQueryClient()
  const markRead = useMutation({ mutationFn: (uuid: string) => setNotificationRead(uuid, true), onSuccess: () => client.invalidateQueries({ queryKey: ['notifications'] }) })
  const readAll = useMutation({ mutationFn: readAllNotifications, onSuccess: () => client.invalidateQueries({ queryKey: ['notifications'] }) })
  const markNodeRead = (node: ActionNode) => {
    const source = getActionExpression(expressionActions, node.uuid).sourceNode?.uuid ?? node.uuid
    const item = notifications.find((notification) => notification.type === 'expression_published' && notification.nodeUuid === source)
    if (item) markRead.mutate(item.uuid)
  }
  const loading = (state: { isLoading: boolean; isError: boolean; error: unknown }) => state.isLoading
    ? <ListSkeleton rows={4} />
    : state.isError ? <p className="empty-state">{(state.error as Error)?.message ?? '加载失败'}</p> : null

  return (
    <TabsRoot value={tab} onValueChange={(value) => switchTab(value as FollowingTab)}>
      <div className="sticky top-0 z-20 mt-[23px] flex flex-wrap items-center justify-between gap-2 bg-paper">
        <TabsList showDivider={false} compact>
          <TabsTrigger value="expressions"><span className="inline-flex items-center gap-1.5"><MessageCircle size={16} />表达{unreadExpression > 0 && <span className="rounded-full bg-signal-soft px-1.5 text-[10px] tabular-nums text-signal">{unreadExpression}</span>}</span></TabsTrigger>
          <TabsTrigger value="graphs" className="ml-5"><span className="inline-flex items-center gap-1.5"><Bookmark size={16} />图<span className="ml-0.5 text-xs tabular-nums text-muted">{source.graphUuids.length}</span></span></TabsTrigger>
          <TabsTrigger value="users"><span className="inline-flex items-center gap-1.5"><UsersRound size={16} />用户<span className="ml-0.5 text-xs tabular-nums text-muted">{source.userUuids.length}</span></span></TabsTrigger>
        </TabsList>
        <button className="text-button text-xs" type="button" disabled={readAll.isPending || !unreadExpression} onClick={() => readAll.mutate()}>全部已读</button>
      </div>
      <TabsContent value="expressions" keepMounted className="pt-2">{loading(expressions) ?? <ActionPostList nodes={visibleExpressionNodes} actions={expressionActions} users={displayUsers} mode="expression" infinite={false} active={active && tab === 'expressions'} unreadNodeUuids={unreadExpressionNodes} onExplore={(node, mode) => { markNodeRead(node); onOpenNode(node, mode) }} renderContext={context} />}</TabsContent>
      <TabsContent value="graphs" keepMounted>{loading(graphsQuery) ?? <FollowedDirectory kind="graphs" graphs={graphsQuery.data?.items ?? []} users={followedUsers} actions={expressionActions} onOpenGraph={onOpenGraph} onSetGraphFollow={onSetGraphFollow} onSetUserFollow={onSetUserFollow} />}</TabsContent>
      <TabsContent value="users" keepMounted>{loading(usersQuery) ?? <FollowedDirectory kind="users" graphs={graphsQuery.data?.items ?? []} users={followedUsers} actions={expressionActions} onOpenGraph={onOpenGraph} onSetGraphFollow={onSetGraphFollow} onSetUserFollow={onSetUserFollow} />}</TabsContent>
    </TabsRoot>
  )
}
