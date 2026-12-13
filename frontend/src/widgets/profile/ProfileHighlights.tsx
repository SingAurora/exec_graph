import { Pencil, Plus } from 'lucide-react'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type MouseEvent } from 'react'
import type { ActionDocumentMode, ActionNode } from '../../entities/expression/model/node-types'
import { getProfileHighlightCandidates, type ProfileHighlightEntry } from '../../entities/profile/lib/profile-highlights'
import type { UserProfile } from '../../entities/profile/model/types'
import { profileHighlightLimit } from '../../entities/profile/model/highlights'
import type { Graph } from '../../entities/graph/model/types'
import { ChooseProfileHighlights } from '../../features/profile-highlights/ui/ChooseProfileHighlights'
import { ProfileHighlightItem } from './ProfileHighlightItem'
import { computeHandCardTarget, SpringValue } from './hand-spring'
import './profile-highlights-hand.css'

interface CardPhysics {
  x: SpringValue
  y: SpringValue
  rot: SpringValue
  scale: SpringValue
  opacity: SpringValue
  rx: SpringValue
  ry: SpringValue
  dealt: boolean
}

const DEFAULT_STAGE_WIDTH = 720
const MAX_TILT_DEG = 10

function formatSlotTransform(
  x: number,
  y: number,
  rot: number,
  rx: number,
  ry: number,
  scale: number,
) {
  return (
    `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0) ` +
    `rotateZ(${rot.toFixed(2)}deg) ` +
    `rotateX(${rx.toFixed(2)}deg) ` +
    `rotateY(${ry.toFixed(2)}deg) ` +
    `scale(${scale.toFixed(4)})`
  )
}

/** 主页最多展示五个自主排序的精选观点；桌面端以弹簧物理扇形手牌呈现，支持抽牌避让与 3D 釉面微光。 */
export function ProfileHighlights({ profile, self, actions, graphs, highlightItems, highlightActions = [], highlightGraphs = [], onOpenNode, onOpenGraph }: {
  profile: UserProfile
  self: boolean
  actions: ActionNode[]
  graphs: Graph[]
  highlightItems?: ActionNode[]
  highlightActions?: ActionNode[]
  highlightGraphs?: Graph[]
  onOpenNode: (node: ActionNode, mode: ActionDocumentMode) => void
  onOpenGraph?: (id: string) => void
}) {
  const [editing, setEditing] = useState(false)
  const [hoveredIndex, setHoveredIndex] = useState(-1)
  const [stageWidth, setStageWidth] = useState(DEFAULT_STAGE_WIDTH)
  const editRef = useRef<HTMLButtonElement>(null)
  const stageRef = useRef<HTMLOListElement>(null)
  const slotRefs = useRef<Map<string, HTMLLIElement>>(new Map())
  const physicsRef = useRef<Map<string, CardPhysics>>(new Map())
  const hoveredIndexRef = useRef(-1)
  const stageWidthRef = useRef(DEFAULT_STAGE_WIDTH)
  const rafRef = useRef<number | null>(null)
  const lastTimeRef = useRef(0)

  const mergedGraphs = useMemo(() => {
    const byId = new Map<string, Graph>()
    for (const graph of highlightGraphs) byId.set(graph.uuid, graph)
    for (const graph of graphs) if (!byId.has(graph.uuid)) byId.set(graph.uuid, graph)
    return [...byId.values()]
  }, [highlightGraphs, graphs])

  const contextActions = useMemo(() => {
    const byId = new Map<string, ActionNode>()
    for (const action of highlightActions) byId.set(action.uuid, action)
    for (const action of actions) if (!byId.has(action.uuid)) byId.set(action.uuid, action)
    return [...byId.values()]
  }, [actions, highlightActions])

  const entries = useMemo<ProfileHighlightEntry[]>(() => {
    if (highlightItems !== undefined) {
      return highlightItems
        .map((node) => ({ node, markdown: node.expressionMarkdown ?? '' }))
        .filter(({ markdown }) => Boolean(markdown.trim()))
        .slice(0, profileHighlightLimit)
    }
    const candidates = getProfileHighlightCandidates(actions, profile.uuid)
    return [...new Set(profile.highlights?.expressionNodeUuids ?? [])]
      .slice(0, profileHighlightLimit)
      .flatMap((id) => candidates.filter(({ node }) => node.uuid === id))
  }, [actions, highlightItems, profile.highlights?.expressionNodeUuids, profile.uuid])

  const isMotionSuppressed = useCallback(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return true
    return (
      window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
      window.matchMedia('(max-width: 640px)').matches
    )
  }, [])

  const applyPhysicsToDom = useCallback((uuid: string, state: CardPhysics) => {
    const slot = slotRefs.current.get(uuid)
    if (!slot) return
    slot.style.transform = formatSlotTransform(
      state.x.v,
      state.y.v,
      state.rot.v,
      state.rx.v,
      state.ry.v,
      state.scale.v,
    )
    slot.style.opacity = Math.max(0, Math.min(1, state.opacity.v)).toFixed(3)
  }, [])

  const startLoop = useCallback(() => {
    if (typeof window === 'undefined' || rafRef.current !== null) return
    lastTimeRef.current = performance.now()
    const tick = (now: number) => {
      const dt = Math.min(0.032, Math.max(0.004, (now - lastTimeRef.current) / 1000))
      lastTimeRef.current = now
      let moving = false
      for (const [uuid, state] of physicsRef.current.entries()) {
        const mx = state.x.step(dt)
        const my = state.y.step(dt)
        const mrot = state.rot.step(dt)
        const mscale = state.scale.step(dt)
        const mopacity = state.opacity.step(dt)
        const mrx = state.rx.step(dt)
        const mry = state.ry.step(dt)
        if (mx || my || mrot || mscale || mopacity || mrx || mry) moving = true
        applyPhysicsToDom(uuid, state)
      }
      if (moving) {
        rafRef.current = requestAnimationFrame(tick)
      } else {
        rafRef.current = null
      }
    }
    rafRef.current = requestAnimationFrame(tick)
  }, [applyPhysicsToDom])

  const syncTargets = useCallback((activeIdx: number, width: number) => {
    const suppressed = isMotionSuppressed()
    const count = entries.length
    entries.forEach((entry, index) => {
      const uuid = entry.node.uuid
      const state = physicsRef.current.get(uuid)
      if (!state) return
      const pose = computeHandCardTarget(index, count, activeIdx, width, suppressed ? true : state.dealt)
      if (suppressed) {
        state.x.snap(pose.x)
        state.y.snap(pose.y)
        state.rot.snap(pose.rot)
        state.scale.snap(pose.scale)
        state.opacity.snap(pose.opacity)
        state.rx.snap(0)
        state.ry.snap(0)
        applyPhysicsToDom(uuid, state)
      } else {
        state.x.target = pose.x
        state.y.target = pose.y
        state.rot.target = pose.rot
        state.scale.target = pose.scale
        state.opacity.target = pose.opacity
        if (activeIdx !== index) {
          state.rx.target = 0
          state.ry.target = 0
        }
      }
    })
    if (!suppressed) startLoop()
  }, [applyPhysicsToDom, entries, isMotionSuppressed, startLoop])

  useEffect(() => {
    hoveredIndexRef.current = hoveredIndex
  }, [hoveredIndex])

  useEffect(() => {
    stageWidthRef.current = stageWidth
  }, [stageWidth])

  // 监听手牌舞台宽度，使 1–5 张卡牌在任意桌面列宽下都不超出左右边界。
  useEffect(() => {
    const stage = stageRef.current
    if (!stage || typeof ResizeObserver === 'undefined') return
    const updateWidth = () => {
      const next = Math.round(stage.clientWidth)
      if (next > 0) setStageWidth(next)
    }
    updateWidth()
    const observer = new ResizeObserver(updateWidth)
    observer.observe(stage)
    return () => observer.disconnect()
  }, [entries.length])

  // 仅随精选列表变化初始化物理状态与错峰发牌，不受悬浮交互打断。
  useLayoutEffect(() => {
    const suppressed = isMotionSuppressed()
    const currentUuids = new Set(entries.map((entry) => entry.node.uuid))
    for (const key of [...physicsRef.current.keys()]) {
      if (!currentUuids.has(key)) physicsRef.current.delete(key)
    }

    const timers: number[] = []
    entries.forEach((entry, index) => {
      const uuid = entry.node.uuid
      let state = physicsRef.current.get(uuid)
      if (!state) {
        const initPose = computeHandCardTarget(index, entries.length, -1, stageWidthRef.current, suppressed)
        state = {
          x: new SpringValue(initPose.x, 280, 23),
          y: new SpringValue(initPose.y, 280, 23),
          rot: new SpringValue(initPose.rot, 280, 23),
          scale: new SpringValue(initPose.scale, 280, 23),
          opacity: new SpringValue(initPose.opacity, 220, 26),
          rx: new SpringValue(0, 320, 26),
          ry: new SpringValue(0, 320, 26),
          dealt: suppressed,
        }
        physicsRef.current.set(uuid, state)
      }
      applyPhysicsToDom(uuid, state)
      if (!suppressed && !state.dealt) {
        const cardState = state
        const timer = window.setTimeout(() => {
          cardState.dealt = true
          syncTargets(hoveredIndexRef.current, stageWidthRef.current)
        }, 50 + index * 65)
        timers.push(timer)
      }
    })

    return () => {
      timers.forEach((id) => window.clearTimeout(id))
    }
  }, [applyPhysicsToDom, entries, isMotionSuppressed, syncTargets])

  // 悬浮态或容器宽度变化时平滑驱动所有卡牌弹簧至最新目标姿态。
  useEffect(() => {
    syncTargets(hoveredIndex, stageWidth)
  }, [hoveredIndex, stageWidth, syncTargets])

  useEffect(() => () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current)
      rafRef.current = null
    }
  }, [])

  const handleCardMouseMove = (uuid: string, index: number, event: MouseEvent<HTMLLIElement>) => {
    if (isMotionSuppressed()) return
    const slot = slotRefs.current.get(uuid)
    const state = physicsRef.current.get(uuid)
    if (!slot || !state) return
    if (hoveredIndex !== index) setHoveredIndex(index)
    const rect = slot.getBoundingClientRect()
    if (!rect.width || !rect.height) return
    const px = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width))
    const py = Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height))
    slot.style.setProperty('--mx', `${(px * 100).toFixed(1)}%`)
    slot.style.setProperty('--my', `${(py * 100).toFixed(1)}%`)
    state.ry.target = (px - 0.5) * MAX_TILT_DEG
    state.rx.target = (0.5 - py) * MAX_TILT_DEG
    startLoop()
  }

  const handleCardLeave = (uuid: string, index: number) => {
    const state = physicsRef.current.get(uuid)
    if (state) {
      state.rx.target = 0
      state.ry.target = 0
    }
    setHoveredIndex((current) => (current === index ? -1 : current))
  }

  if (!self && !entries.length) return null

  return (
    <section className="border-b border-line py-5">
      <div className="mb-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <h3 className="text-sm font-semibold">精选观点</h3>
          {entries.length > 0 && (
            <span className="text-xs tabular-nums text-muted">
              {entries.length}/{profileHighlightLimit}
            </span>
          )}
        </div>
        {self && entries.length > 0 && (
          <button ref={editRef} type="button" className="text-button text-xs" onClick={() => setEditing(true)}>
            <Pencil size={13} />
            编辑精选
          </button>
        )}
      </div>
      {!entries.length && (
        <div className="rounded-lg border border-dashed border-line bg-surface/40 px-4 py-5 text-center">
          <p className="text-sm text-muted">挑几条最能代表你想法的观点放在这里，最多 5 条</p>
          <button ref={editRef} type="button" className="quiet-button mt-3 text-xs" onClick={() => setEditing(true)}>
            <Plus size={14} />
            挑选观点
          </button>
        </div>
      )}
      {entries.length > 0 && (
        <ol ref={stageRef} className="profile-hand-stage" data-highlight-hand="fan">
          {entries.map((entry, index) => {
            const uuid = entry.node.uuid
            const isActive = hoveredIndex === index
            return (
              <li
                key={uuid}
                ref={(node) => {
                  if (node) slotRefs.current.set(uuid, node)
                  else slotRefs.current.delete(uuid)
                }}
                className="profile-hand-slot min-w-0"
                data-active={isActive ? 'true' : undefined}
                data-solo={entries.length === 1 ? 'true' : undefined}
                style={{ zIndex: isActive ? 40 : 10 + index }}
                onMouseEnter={() => setHoveredIndex(index)}
                onMouseMove={(event) => handleCardMouseMove(uuid, index, event)}
                onMouseLeave={() => handleCardLeave(uuid, index)}
                onFocus={() => setHoveredIndex(index)}
                onBlur={(event) => {
                  if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
                    handleCardLeave(uuid, index)
                  }
                }}
              >
                <ProfileHighlightItem
                  entry={entry}
                  rank={index + 1}
                  active={isActive}
                  actions={contextActions}
                  graphs={mergedGraphs}
                  onOpenNode={onOpenNode}
                  onOpenGraph={onOpenGraph}
                />
              </li>
            )
          })}
        </ol>
      )}
      {editing && (
        <ChooseProfileHighlights
          userUuid={profile.uuid}
          highlights={profile.highlights}
          initialEntries={entries}
          graphs={mergedGraphs}
          returnFocusRef={editRef}
          onClose={() => setEditing(false)}
        />
      )}
    </section>
  )
}
