import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { getProfileActivity } from '../../entities/action/lib/profile-activity'
import type { ActionDocumentMode, ActionNode } from '../../entities/action/model/types'
import { ListEnd } from '../../shared/ui/ListEnd'
import { ListEmptyState } from '../../shared/ui/empty-state/EmptyState'
import { ProfileTimelineItem } from './ProfileTimelineItem'

const pageSize = 10

/** 主页行动时间线；支持保留隐藏面板的滚动位置。 */
export function ProfileHome({ userUuid, actions, active, onOpenNode }: {
  userUuid: string
  actions: ActionNode[]
  active: boolean
  onOpenNode: (node: ActionNode, mode: ActionDocumentMode) => void
}) {
  const [visibleCount, setVisibleCount] = useState(pageSize)
  const timelineRef = useRef<HTMLDivElement>(null)
  const scrollTop = useRef(0)
  const endRef = useRef<HTMLParagraphElement>(null)
  const activity = useMemo(() => getProfileActivity(actions, userUuid), [actions, userUuid])
  const visibleActivity = activity.slice(0, visibleCount)
  const hasMore = visibleCount < activity.length

  useLayoutEffect(() => {
    if (active && timelineRef.current) timelineRef.current.scrollTop = scrollTop.current
  }, [active])

  useEffect(() => {
    const end = endRef.current
    const root = timelineRef.current
    if (!active || !hasMore || !end || !root) return
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return
      observer.disconnect()
      setVisibleCount((count) => count + pageSize)
    }, { root, rootMargin: '80px 0px' })
    observer.observe(end)
    return () => observer.disconnect()
  }, [active, hasMore, visibleCount])

  return (
    <section className="py-5">
      <div className="mb-4 flex min-h-7 items-center justify-between gap-3">
        <h3 className="text-sm font-semibold">时间线</h3>
      </div>
      <div
        ref={timelineRef}
        className="h-[420px] overflow-y-auto overscroll-contain rounded-lg border border-line px-4 py-4 [scrollbar-gutter:stable]"
        tabIndex={0}
        onScroll={(event) => { if (active) scrollTop.current = event.currentTarget.scrollTop }}
      >
        {!activity.length && <ListEmptyState compact />}
        <div>
          {visibleActivity.map((item, index) => (
            <ProfileTimelineItem key={item.node.uuid} node={item.node} last={index === visibleActivity.length - 1} onOpenNode={onOpenNode} />
          ))}
        </div>
        {activity.length > 0 && <ListEnd ref={endRef} hasMore={hasMore} className="py-6" />}
      </div>
    </section>
  )
}
