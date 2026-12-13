import { useMemo } from 'react'
import type { ActionNode } from '../../../entities/expression/model/node-types'
import { sortActionsNewestFirst } from '../../../entities/expression/lib/expressions'
import { getGraphActivity } from '../../../entities/graph/lib/activity'
import { GraphAvatar } from '../../../entities/graph/ui/GraphAvatar'
import { GraphPreview } from '../../../entities/graph/ui/GraphPreview'
import { FollowButton } from '../../../features/follow/ui/FollowButton'
import type { Graph } from '../../../entities/graph/model/types'
import type { UserProfile } from '../../../entities/profile/model/types'
import { Avatar } from '../../../shared/ui/Avatar'
import { getMarkdownSummary } from '../../../shared/lib/markdownSummary'
import { ProfilePreview } from '../../../entities/profile/ui/ProfilePreview'
import { ListEmptyState } from '../../../shared/ui/empty-state/EmptyState'
import { ListEnd } from '../../../shared/ui/ListEnd'

type Props = {
  kind: 'graphs' | 'users'
  graphs: Graph[]
  users: UserProfile[]
  actions: ActionNode[]
  onOpenGraph: (id: string) => void
  onSetGraphFollow: (id: string, following: boolean) => boolean | Promise<boolean>
  onSetUserFollow: (id: string, following: boolean) => boolean | Promise<boolean>
  followingGraphUuids: string[]
  followingUserUuids: string[]
}

/** Followed objects with independent navigation and unsubscribe controls. */
export function FollowedDirectory({ kind, graphs, users, actions, onOpenGraph, onSetGraphFollow, onSetUserFollow, followingGraphUuids, followingUserUuids }: Props) {
  const activities = useMemo(() => graphs.map((graph) => getGraphActivity(graph, actions))
    .sort((a, b) => Date.parse(b.lastActionAt ?? b.graph.createdAt) - Date.parse(a.lastActionAt ?? a.graph.createdAt)), [graphs, actions])
  const recentByUser = useMemo(() => {
    const latest = new Map<string, string>()
    for (const user of users) if (user.recentActionAt) latest.set(user.uuid, user.recentActionAt)
    for (const node of sortActionsNewestFirst(actions)) if (!latest.has(node.authorUuid)) latest.set(node.authorUuid, node.createdAt)
    return latest
  }, [actions, users])
  const people = [...users].sort((a, b) => Date.parse(recentByUser.get(b.uuid) ?? '1970-01-01') - Date.parse(recentByUser.get(a.uuid) ?? '1970-01-01') || a.name.localeCompare(b.name, 'zh-CN'))
  const empty = kind === 'graphs' ? activities.length === 0 : users.length === 0
  return (
    <section>
      {empty ? <ListEmptyState />
        : <>
        <ul className="divide-y divide-line/60">
          {kind === 'graphs' ? activities.map(({ graph, participantCount, problemCount, expressionCount }) => {
            const previewGraph = { ...graph, participantCount, problemCount, expressionCount }
            return (
              <li key={graph.uuid} className="flex items-center gap-4 py-4">
                <div className="flex min-w-0 flex-1 items-start gap-3.5">
                  <GraphPreview
                    graph={previewGraph}
                    graphUuid={graph.uuid}
                    title={graph.title}
                    onOpen={onOpenGraph}
                    className="inline-flex shrink-0 rounded-lg border-0 bg-transparent p-0 focus-visible:outline-2 focus-visible:outline-signal"
                  >
                    <GraphAvatar graph={graph} size="card" />
                  </GraphPreview>
                  <div className="grid min-w-0 flex-1 gap-0.5">
                    <GraphPreview
                      graph={previewGraph}
                      graphUuid={graph.uuid}
                      title={graph.title}
                      onOpen={onOpenGraph}
                      className="min-w-0 max-w-full rounded-sm border-0 bg-transparent p-0 text-left hover:text-signal focus-visible:outline-2 focus-visible:outline-signal"
                    >
                      <strong className="block truncate text-base font-semibold leading-6">{graph.title}</strong>
                    </GraphPreview>
                    <p className="truncate text-sm leading-6 text-copy">{getMarkdownSummary(graph.description) || '暂无简介'}</p>
                  </div>
                </div>
                <FollowButton kind="graph" name={graph.title} following={followingGraphUuids.includes(graph.uuid)} onChange={(next) => onSetGraphFollow(graph.uuid, next)} />
              </li>
            )
          }) : people.map((user) => <li key={user.uuid} className="flex items-center gap-4 py-4">
            <div className="flex min-w-0 flex-1 items-start gap-3.5">
              <ProfilePreview profile={user} userUuid={user.uuid} className="inline-flex shrink-0 rounded-lg focus-visible:outline-2 focus-visible:outline-signal"><Avatar profile={user} size="profile" /></ProfilePreview>
              <div className="grid min-w-0 flex-1 gap-0.5"><ProfilePreview profile={user} userUuid={user.uuid} className="min-w-0 rounded-sm hover:text-signal focus-visible:outline-2 focus-visible:outline-signal"><strong className="block truncate text-base font-semibold leading-6">{user.name}</strong></ProfilePreview><p className="truncate text-sm leading-6 text-copy">{getMarkdownSummary(user.bio) || '暂无简介'}</p></div>
            </div>
            <FollowButton kind="user" name={user.name} following={followingUserUuids.includes(user.uuid)} onChange={(next) => onSetUserFollow(user.uuid, next)} />
          </li>)}
        </ul>
        <ListEnd hasMore={false} className="py-7" />
        </>}
    </section>
  )
}
