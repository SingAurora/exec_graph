import { useMemo } from 'react'
import { getProfileActivity } from '../../entities/action/lib/profile-activity'
import type { ActionDocumentMode, ActionNode } from '../../entities/action/model/types'
import type { Graph } from '../../entities/graph/model/types'
import { useInfiniteList } from '../../shared/lib/useInfiniteList'
import { ListEnd } from '../../shared/ui/ListEnd'
import { ListEmptyState } from '../../shared/ui/empty-state/EmptyState'
import { ProfileTimelineItem } from './ProfileTimelineItem'

/** 主页行动时间线；随页面自然滚动并展示所属行动图上下文。 */
export function ProfileHome({ userUuid, actions, graphs = [], active, onOpenNode, onOpenGraph }: {
  userUuid: string
  actions: ActionNode[]
  graphs?: Graph[]
  active: boolean
  onOpenNode: (node: ActionNode, mode: ActionDocumentMode) => void
  onOpenGraph?: (id: string) => void
}) {
  const activity = useMemo(() => getProfileActivity(actions, userUuid), [actions, userUuid])
  const { visibleCount, endRef, hasMore } = useInfiniteList({ itemCount: activity.length, infinite: true, active })
  const visibleActivity = activity.slice(0, visibleCount)

  return (
    <section className="py-5">
      <div className="mb-4 flex min-h-7 items-center justify-between gap-3">
        <h3 className="text-sm font-semibold">时间线</h3>
      </div>
      {!activity.length && <ListEmptyState compact />}
      {activity.length > 0 && (
        <div className="pt-1">
          {visibleActivity.map((item, index) => (
            <ProfileTimelineItem
              key={item.node.uuid}
              node={item.node}
              graph={graphs.find((graph) => graph.uuid === item.node.graphUuid)}
              last={index === visibleActivity.length - 1}
              onOpenNode={onOpenNode}
              onOpenGraph={onOpenGraph}
            />
          ))}
        </div>
      )}
      {activity.length > 0 && <ListEnd ref={endRef} hasMore={hasMore} className="py-6" />}
    </section>
  )
}
