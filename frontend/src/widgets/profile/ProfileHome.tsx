import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { getProfileActivity } from '../../entities/profile/lib/profile-activity'
import type { ActionDocumentMode, ActionNode } from '../../entities/expression/model/node-types'
import type { Graph } from '../../entities/graph/model/types'
import { ListEnd } from '../../shared/ui/ListEnd'
import { EmptyState } from '../../shared/ui/empty-state/EmptyState'
import { ProfileTimelineItem } from './ProfileTimelineItem'
import './profile-timeline.css'

const pageSize = 10
const MIN_SPINE_PROGRESS = 0.16

/** 主页行动时间线；带滚动进度流光轴、最新足迹脉冲与条目交错入场动效，并保留滚动位置。 */
export function ProfileHome({ userUuid, self = false, actions, graphs = [], active, onOpenNode, onOpenGraph }: {
  userUuid: string
  self?: boolean
  actions: ActionNode[]
  graphs?: Graph[]
  active: boolean
  onOpenNode: (node: ActionNode, mode: ActionDocumentMode) => void
  onOpenGraph?: (id: string) => void
}) {
  const [visibleCount, setVisibleCount] = useState(pageSize)
  const [scrollProgress, setScrollProgress] = useState(MIN_SPINE_PROGRESS)
  const [revealedIds, setRevealedIds] = useState<Set<string>>(() => new Set())
  const [observerReady, setObserverReady] = useState(false)
  const timelineRef = useRef<HTMLDivElement>(null)
  const scrollTop = useRef(0)
  const rafRef = useRef<number | null>(null)
  const endRef = useRef<HTMLParagraphElement>(null)
  const activity = useMemo(() => getProfileActivity(actions, userUuid), [actions, userUuid])
  const visibleActivity = activity.slice(0, visibleCount)
  const hasMore = visibleCount < activity.length

  const measureProgress = useCallback(() => {
    const el = timelineRef.current
    if (!el) return
    const maxScroll = el.scrollHeight - el.clientHeight
    if (maxScroll <= 4) {
      setScrollProgress(1)
      return
    }
    const ratio = Math.min(1, Math.max(0, el.scrollTop / maxScroll))
    setScrollProgress(MIN_SPINE_PROGRESS + (1 - MIN_SPINE_PROGRESS) * ratio)
  }, [])

  useLayoutEffect(() => {
    if (!active) return
    if (timelineRef.current) timelineRef.current.scrollTop = scrollTop.current
    const frame = requestAnimationFrame(measureProgress)
    return () => cancelAnimationFrame(frame)
  }, [active, visibleCount, activity.length, measureProgress])

  useEffect(() => () => {
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current)
  }, [])

  // 观察进入滚动视口的时间线条目，首次出现时触发柔和的错峰入场，已显现条目不再闪烁。
  useEffect(() => {
    const root = timelineRef.current
    if (!active || !root || activity.length === 0 || typeof IntersectionObserver === 'undefined') return
    const frame = requestAnimationFrame(() => setObserverReady(true))
    const observer = new IntersectionObserver((entries) => {
      const entered: string[] = []
      for (const entry of entries) {
        if (!entry.isIntersecting) continue
        const id = entry.target.getAttribute('data-timeline-node')
        if (id) entered.push(id)
        observer.unobserve(entry.target)
      }
      if (entered.length === 0) return
      setRevealedIds((current) => {
        let changed = false
        const next = new Set(current)
        for (const id of entered) {
          if (!next.has(id)) {
            next.add(id)
            changed = true
          }
        }
        return changed ? next : current
      })
    }, { root, rootMargin: '24px 0px', threshold: 0.08 })

    const nodes = root.querySelectorAll('[data-timeline-node]')
    nodes.forEach((el) => {
      const id = el.getAttribute('data-timeline-node')
      if (id && !revealedIds.has(id)) observer.observe(el)
    })

    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
    }
  }, [active, visibleCount, activity.length, revealedIds])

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

  const handleScroll = (event: React.UIEvent<HTMLDivElement>) => {
    if (!active) return
    scrollTop.current = event.currentTarget.scrollTop
    if (rafRef.current !== null) return
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = null
      measureProgress()
    })
  }

  if (!self && !activity.length) return null

  return (
    <section className="py-5">
      <div className="mb-4 flex min-h-7 items-center justify-between gap-3">
        <h3 className="text-sm font-semibold">时间线</h3>
        {activity.length > 0 && (
          <span className="text-xs tabular-nums text-muted">{activity.length} 条记录</span>
        )}
      </div>
      <div
        ref={timelineRef}
        className="max-h-[420px] overflow-y-auto overscroll-contain rounded-lg border border-line overflow-x-hidden thin-scroll px-4 py-4 [scrollbar-gutter:stable]"
        tabIndex={0}
        onScroll={handleScroll}
      >
        {!activity.length && (
          <EmptyState
            compact
            title="还没有行动记录"
            description="点击「记录行动」记下你的第一步实践，时间线会按日期串起你的全部足迹。"
          />
        )}
        {activity.length > 0 && (
          <div className="profile-timeline-list relative pr-3">
            {visibleActivity.length > 1 && (
              <>
                <span className="pointer-events-none absolute bottom-5 left-[99px] top-5 w-px bg-line/80 max-[640px]:left-[11px]" />
                <span
                  className="profile-timeline-spine pointer-events-none absolute bottom-5 left-[99px] top-5 w-[1.5px] -translate-x-[0.25px] origin-top rounded-full bg-gradient-to-b from-signal via-signal/80 to-signal/30 max-[640px]:left-[11px]"
                  style={{ transform: `scaleY(${scrollProgress})` }}
                />
              </>
            )}
            {visibleActivity.map((item, index) => {
              const revealed = revealedIds.has(item.node.uuid)
              const revealState = observerReady ? (revealed ? 'visible' : 'pending') : undefined
              return (
                <ProfileTimelineItem
                  key={item.node.uuid}
                  node={item.node}
                  graph={graphs.find((graph) => graph.uuid === item.node.graphUuid)}
                  self={self}
                  first={index === 0}
                  revealState={revealState}
                  delayMs={Math.min(index, 6) * 45}
                  onOpenNode={onOpenNode}
                  onOpenGraph={onOpenGraph}
                />
              )
            })}
          </div>
        )}
        {activity.length > 0 && <ListEnd ref={endRef} hasMore={hasMore} className="py-6" />}
      </div>
    </section>
  )
}
