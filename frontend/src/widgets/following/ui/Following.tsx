import { Bookmark, MessageCircle, ScrollText, UsersRound } from 'lucide-react'
import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { ActionNode, ActionDocumentMode } from '../../../entities/action/model/types'
import type { ActionReference } from '../../../entities/action/lib/references'
import { getActionReferences } from '../../../entities/action/lib/references'
import { getSatisfiedAgreementResponses } from '../../../entities/action/lib/agreement-responses'
import { getActionExpression } from '../../../entities/action/lib/expressions'
import { getFollowedAgreementRecipient } from '../../../entities/following/lib/activity'
import { ProfilePreview } from '../../../entities/profile/ui/ProfilePreview'
import type { Graph } from '../../../entities/graph/model/types'
import { GraphContextLink } from '../../../entities/graph/ui/GraphContextLink'
import { TabsContent, TabsList, TabsRoot, TabsTrigger } from '../../../shared/ui/tabs/Tabs'
import { ActionPostList } from '../../action-posts/ui/ActionPostList'
import { AgreementResponseList } from '../../agreement-responses/ui/AgreementResponseList'
import { FollowedDirectory } from './FollowedDirectory'
import { ListSkeleton } from '../../../shared/ui/ListSkeleton'
import { firstLevelPageCache } from '../../../shared/lib/query-cache'
import { followingKeys, followingTabKeys, readFollowing, readFollowingAgreements, readFollowingExpressions, readFollowingGraphs, readFollowingUsers } from '../../../entities/following/api/following'
import { readAllNotifications, readNotifications, setNotificationRead } from '../../../entities/notification/api/notifications'
import type { FollowedSources } from '../../../entities/following/model/types'

type FollowingTab = 'expressions' | 'agreements' | 'graphs' | 'users'
type Props = {
  scope: string
  sources?: FollowedSources
  active: boolean
  initialTab?: FollowingTab
  onOpenGraph: (id: string) => void
  onOpenNode: (node: ActionNode, mode: ActionDocumentMode) => void
  onOpenReference: (reference: ActionReference) => void
  onSetGraphFollow: (id: string, following: boolean) => boolean | Promise<boolean>
  onSetUserFollow: (id: string, following: boolean) => boolean | Promise<boolean>
}

/** 关注列表最多 20 条：未读优先，未读不足时用已读补满。 */
function prioritizeUnread<T>(items: T[], isUnread: (item: T) => boolean, limit = 20): T[] {
  const unread = items.filter(isUnread)
  const read = items.filter((item) => !isUnread(item))
  return [...unread, ...read].slice(0, limit)
}

/** 关注页按 Tab 懒加载：每个栏目只在自己激活时请求对应资源。 */
export function Following({ scope, active, initialTab = 'expressions', sources: sourcesProp, onOpenGraph, onOpenNode, onOpenReference, onSetGraphFollow, onSetUserFollow }: Props) {
  const [tab, setTab] = useState<FollowingTab>(initialTab)
  const scrollPositions = useRef<Partial<Record<FollowingTab, number>>>({})
  const pendingScroll = useRef<number | undefined>(undefined)

  const sources = useQuery({ queryKey: followingKeys.sources(scope), queryFn: ({ signal }) => readFollowing(signal), enabled: active && !sourcesProp, ...firstLevelPageCache })
  const expressions = useQuery({ queryKey: followingTabKeys.expressions(scope), queryFn: ({ signal }) => readFollowingExpressions(signal), enabled: active && tab === 'expressions', ...firstLevelPageCache })
  const agreements = useQuery({ queryKey: followingTabKeys.agreements(scope), queryFn: ({ signal }) => readFollowingAgreements(signal), enabled: active && tab === 'agreements', ...firstLevelPageCache })
  const graphsQuery = useQuery({ queryKey: followingTabKeys.graphs(scope), queryFn: ({ signal }) => readFollowingGraphs(signal), enabled: active && tab === 'graphs', ...firstLevelPageCache })
  const usersQuery = useQuery({ queryKey: followingTabKeys.users(scope), queryFn: ({ signal }) => readFollowingUsers(signal), enabled: active && tab === 'users', ...firstLevelPageCache })
  const notificationQuery = useQuery({ queryKey: ['notifications', 'unread'], queryFn: ({ signal }) => readNotifications('unread', 1, signal), enabled: active })
  const notifications = useMemo(() => notificationQuery.data?.items ?? [], [notificationQuery.data?.items])
  const unreadExpression = notificationQuery.data?.unreadExpressionCount ?? 0
  const unreadAgreement = notificationQuery.data?.unreadAgreementCount ?? 0
  const unreadExpressionNodes = useMemo(() => new Set(notifications.filter((item) => item.type === 'expression_published').map((item) => item.nodeUuid)), [notifications])
  const unreadAgreementNodes = useMemo(() => new Set(notifications.filter((item) => item.type === 'agreement_reply').map((item) => item.nodeUuid)), [notifications])

  const source = sourcesProp ?? sources.data ?? { userUuids: [], graphUuids: [], users: [] }
  const followedUsers = useMemo(() => [...new Map([...source.users, ...(usersQuery.data?.items ?? [])].map((user) => [user.uuid, user])).values()], [source.users, usersQuery.data?.items])

  const expressionActions = useMemo(() => expressions.data?.actions ?? [], [expressions.data?.actions])
  const expressionNodes = useMemo(() => expressions.data?.items ?? [], [expressions.data?.items])
  const visibleExpressionNodes = useMemo(() => prioritizeUnread(expressionNodes, (node) => unreadExpressionNodes.has(getActionExpression(expressionActions, node.uuid).sourceNode?.uuid ?? node.uuid)), [expressionNodes, expressionActions, unreadExpressionNodes])
  const agreementActions = useMemo(() => agreements.data?.actions ?? [], [agreements.data?.actions])
  const agreementReferences = useMemo(() => {
    const selected = new Set((agreements.data?.items ?? []).map((item) => item.uuid))
    return getSatisfiedAgreementResponses(getActionReferences(agreementActions)).filter((reference) => selected.has(reference.target.uuid))
  }, [agreementActions, agreements.data?.items])
  const visibleAgreementReferences = useMemo(() => prioritizeUnread(agreementReferences, (reference) => unreadAgreementNodes.has(reference.target.uuid)), [agreementReferences, unreadAgreementNodes])
  // 回应者不一定是我关注的人；行动和引用自带的 author 资料必须合并进显示用户表。
  const displayUsers = useMemo(() => {
    const byId = new Map(followedUsers.map((user) => [user.uuid, user]))
    const remember = (node?: ActionNode) => {
      if (node?.author && !byId.has(node.author.uuid)) byId.set(node.author.uuid, node.author)
    }
    for (const node of expressionActions) remember(node)
    for (const reference of agreementReferences) { remember(reference.source); remember(reference.target) }
    return [...byId.values()]
  }, [agreementReferences, expressionActions, followedUsers])

  const activeGraphs = useMemo<Graph[]>(() => tab === 'graphs' ? graphsQuery.data?.items ?? [] : tab === 'agreements' ? agreements.data?.graphs ?? [] : expressions.data?.graphs ?? [], [tab, graphsQuery.data?.items, expressions.data?.graphs, agreements.data?.graphs])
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
  const agreementContext = (reference: ActionReference) => {
    const recipientUuid = getFollowedAgreementRecipient(reference, source)
    const recipient = displayUsers.find((user) => user.uuid === recipientUuid)
    if (!recipientUuid) return context(reference.target)
    return (
      <div className="grid gap-1.5">{context(reference.target)}<p className="text-xs leading-5 text-muted">回应了你关注的 <ProfilePreview profile={recipient} userUuid={recipientUuid} className="rounded-sm text-xs hover:text-signal">{recipient?.name ?? recipientUuid}</ProfilePreview></p></div>
    )
  }

  const client = useQueryClient()
  const markRead = useMutation({ mutationFn: (uuid: string) => setNotificationRead(uuid, true), onSuccess: () => client.invalidateQueries({ queryKey: ['notifications'] }) })
  const readAll = useMutation({ mutationFn: readAllNotifications, onSuccess: () => client.invalidateQueries({ queryKey: ['notifications'] }) })
  const markNodeRead = (node: ActionNode) => {
    const source = getActionExpression(expressionActions, node.uuid).sourceNode?.uuid ?? node.uuid
    const item = notifications.find((notification) => notification.type === 'expression_published' && notification.nodeUuid === source)
    if (item) markRead.mutate(item.uuid)
  }
  const markAgreementRead = (reference: ActionReference) => {
    const item = notifications.find((notification) => notification.type === 'agreement_reply' && notification.nodeUuid === reference.target.uuid)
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
          <TabsTrigger value="agreements"><span className="inline-flex items-center gap-1.5"><ScrollText size={16} />约定{unreadAgreement > 0 && <span className="rounded-full bg-signal-soft px-1.5 text-[10px] tabular-nums text-signal">{unreadAgreement}</span>}</span></TabsTrigger>
                    <TabsTrigger value="graphs" className="ml-5"><span className="inline-flex items-center gap-1.5"><Bookmark size={16} />图<span className="ml-0.5 text-xs tabular-nums text-muted">{source.graphUuids.length}</span></span></TabsTrigger>
          <TabsTrigger value="users"><span className="inline-flex items-center gap-1.5"><UsersRound size={16} />用户<span className="ml-0.5 text-xs tabular-nums text-muted">{source.userUuids.length}</span></span></TabsTrigger>
        </TabsList>
        <button className="text-button text-xs" type="button" disabled={readAll.isPending || (!unreadExpression && !unreadAgreement)} onClick={() => readAll.mutate()}>全部已读</button>
      </div>
      <TabsContent value="expressions" keepMounted className="pt-2">{loading(expressions) ?? <ActionPostList nodes={visibleExpressionNodes} actions={expressionActions} users={displayUsers} mode="expression" infinite={false} active={active && tab === 'expressions'} unreadNodeUuids={unreadExpressionNodes} onExplore={(node, mode) => { markNodeRead(node); onOpenNode(node, mode) }} renderContext={context} />}</TabsContent>
      <TabsContent value="agreements" keepMounted className="pt-2">{loading(agreements) ?? <AgreementResponseList references={visibleAgreementReferences} users={displayUsers} active={active && tab === 'agreements'} unreadTargetUuids={unreadAgreementNodes} onExplore={(reference) => { markAgreementRead(reference); onOpenReference(reference) }} renderContext={agreementContext} />}</TabsContent>
      <TabsContent value="graphs" keepMounted>{loading(graphsQuery) ?? <FollowedDirectory kind="graphs" graphs={graphsQuery.data?.items ?? []} users={followedUsers} actions={expressionActions} onOpenGraph={onOpenGraph} onSetGraphFollow={onSetGraphFollow} onSetUserFollow={onSetUserFollow} />}</TabsContent>
      <TabsContent value="users" keepMounted>{loading(usersQuery) ?? <FollowedDirectory kind="users" graphs={graphsQuery.data?.items ?? []} users={followedUsers} actions={expressionActions} onOpenGraph={onOpenGraph} onSetGraphFollow={onSetGraphFollow} onSetUserFollow={onSetUserFollow} />}</TabsContent>
    </TabsRoot>
  )
}
