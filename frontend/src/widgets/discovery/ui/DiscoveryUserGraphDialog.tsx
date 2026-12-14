import { Minus, Plus, RotateCcw, UsersRound, X } from 'lucide-react'
import { Dialog as RadixDialog } from 'radix-ui'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  discoveryUserKeys,
  readFeedUserGraph,
  type DiscoveryUser,
  type FeedUserGraph,
} from '../../../entities/profile/api/profiles'
import { EmptyState } from '../../../shared/ui/empty-state/EmptyState'
import { layoutDiscoveryUserGraph } from '../lib/user-graph-layout'
import { DiscoveryUserGraphCanvas } from './DiscoveryUserGraphCanvas'
import { DiscoveryUserGraphHoverCard } from './DiscoveryUserGraphHoverCard'

type Props = {
  open: boolean
  remote?: boolean
  fallbackUsers?: DiscoveryUser[]
  onOpenChange: (open: boolean) => void
}

/** 发现页「用户图」悬浮大画布弹窗：去中心化力导向关系网，节点纯头像呈现，悬停高亮互引关系与避让资料卡，点击直达主页。 */
export function DiscoveryUserGraphDialog({
  open,
  remote = false,
  fallbackUsers = [],
  onOpenChange,
}: Props) {
  const canvasRef = useRef<HTMLDivElement>(null)
  const [hoveredId, setHoveredId] = useState<string | null>(null)
  const [failedAvatars, setFailedAvatars] = useState<Record<string, boolean>>({})
  const [zoom, setZoom] = useState(1)
  const [pan, setPan] = useState({ x: 0, y: 0 })
  const dragRef = useRef({
    active: false,
    moved: false,
    startX: 0,
    startY: 0,
    baseX: 0,
    baseY: 0,
  })

  const graphQuery = useQuery({
    queryKey: discoveryUserKeys.graph(30),
    queryFn: ({ signal }) => readFeedUserGraph(30, signal),
    enabled: open && remote,
    staleTime: 60_000,
  })

  const graphData = useMemo<FeedUserGraph>(() => {
    if (remote) {
      return graphQuery.data ?? { totalUsers: 0, totalCitations: 0, nodes: [], edges: [] }
    }
    const nodes = fallbackUsers.slice(0, 30).map((u) => ({
      uuid: u.uuid,
      name: u.name,
      avatar: u.avatar ?? '',
      bio: u.bio,
      citationCount: u.citationCount,
      expressionCount: u.expressionCount,
      topExpressionTitle: u.topExpressions[0]?.expressionTitle,
      topExpressionGraphTitle: u.topExpressions[0]?.graphTitle,
    }))
    return {
      totalUsers: fallbackUsers.length,
      totalCitations: nodes.reduce((sum, n) => sum + n.citationCount, 0),
      nodes,
      edges: [],
    }
  }, [remote, graphQuery.data, fallbackUsers])

  const layout = useMemo(
    () => layoutDiscoveryUserGraph(graphData.nodes, graphData.edges),
    [graphData.nodes, graphData.edges],
  )

  const citedAuthorCount = useMemo(
    () => graphData.nodes.filter((n) => n.citationCount > 0).length,
    [graphData.nodes],
  )

  const connectedByUser = useMemo(() => {
    const map = new Map<string, Set<string>>()
    for (const edge of layout.edges) {
      const a = map.get(edge.fromUserUuid) ?? new Set<string>()
      a.add(edge.toUserUuid)
      map.set(edge.fromUserUuid, a)
      const b = map.get(edge.toUserUuid) ?? new Set<string>()
      b.add(edge.fromUserUuid)
      map.set(edge.toUserUuid, b)
    }
    return map
  }, [layout.edges])

  // 非 passive 滚轮监听，确保平滑缩放且不触发背景页面联动滚动或控制台警告
  useEffect(() => {
    const el = canvasRef.current
    if (!open || !el || layout.nodes.length === 0) return
    const handleWheel = (event: WheelEvent) => {
      event.preventDefault()
      const delta = event.deltaY < 0 ? 0.12 : -0.12
      setZoom((curr) => Math.max(0.75, Math.min(2.1, Math.round((curr + delta) * 100) / 100)))
    }
    el.addEventListener('wheel', handleWheel, { passive: false })
    return () => el.removeEventListener('wheel', handleWheel)
  }, [open, layout.nodes.length])

  const hoveredNode = hoveredId ? layout.nodes.find((n) => n.uuid === hoveredId) : undefined
  const hoveredNeighbors = hoveredId ? connectedByUser.get(hoveredId) : undefined
  const hoveredConnections = useMemo(() => {
    if (!hoveredId) return []
    const byId = new Map(layout.nodes.map((n) => [n.uuid, n]))
    return layout.edges
      .filter((e) => e.fromUserUuid === hoveredId || e.toUserUuid === hoveredId)
      .map((e) => {
        const peerId = e.fromUserUuid === hoveredId ? e.toUserUuid : e.fromUserUuid
        return { uuid: peerId, name: byId.get(peerId)?.name || '作者', count: e.interactionCount }
      })
      .sort((a, b) => b.count - a.count)
      .slice(0, 4)
  }, [hoveredId, layout.edges, layout.nodes])

  const resetView = () => {
    setZoom(1)
    setPan({ x: 0, y: 0 })
  }

  const handleOpenChange = (next: boolean) => {
    if (!next) {
      setHoveredId(null)
      resetView()
    }
    onOpenChange(next)
  }

  const adjustZoom = (delta: number) => {
    setZoom((curr) => Math.max(0.75, Math.min(2.1, Math.round((curr + delta) * 100) / 100)))
  }

  const navigateToProfile = (uuid: string) => {
    if (dragRef.current.moved) return
    handleOpenChange(false)
    window.location.hash = `profile?${new URLSearchParams({ userUuid: uuid }).toString()}`
  }

  const headerSubtitle = graphData.nodes.length === 0
    ? '按被他人引用次数呈现社区活跃作者与跨图互引脉络'
    : citedAuthorCount > 0
      ? `共 ${graphData.nodes.length} 位活跃作者 · 其中 ${citedAuthorCount} 位获跨作者引用（累计 ${graphData.totalCitations} 次）`
      : `共 ${graphData.nodes.length} 位活跃作者 · 暂未产生跨作者引用`

  return (
    <RadixDialog.Root open={open} onOpenChange={handleOpenChange}>
      <RadixDialog.Portal>
        <RadixDialog.Overlay className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[2px]" />
        <RadixDialog.Content
          data-discovery-user-graph-dialog
          className="fixed left-1/2 top-1/2 z-50 flex max-h-[88vh] w-[min(92vw,980px)] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-2xl border border-line bg-surface text-ink shadow-app outline-none"
        >
          <header className="flex shrink-0 items-center justify-between gap-3 border-b border-line/80 px-5 py-3.5">
            <div className="min-w-0">
              <RadixDialog.Title className="inline-flex items-center gap-2 text-[15px] font-semibold text-ink">
                <UsersRound size={16} className="shrink-0 text-signal" />
                用户引用图
              </RadixDialog.Title>
              <RadixDialog.Description className="mt-0.5 text-xs text-muted">
                {headerSubtitle}
              </RadixDialog.Description>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              {layout.nodes.length > 0 && (
                <div className="mr-1 inline-flex items-center gap-0.5 rounded-lg border border-line/80 bg-paper p-0.5">
                  <button
                    type="button"
                    title="缩小画布"
                    onClick={() => adjustZoom(-0.2)}
                    className="grid size-7 cursor-pointer place-items-center rounded-md border-0 bg-transparent text-muted transition hover:bg-soft hover:text-ink"
                  >
                    <Minus size={13} />
                  </button>
                  <button
                    type="button"
                    title="重置画布视图（也可双击空白处）"
                    onClick={resetView}
                    className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-md border-0 bg-transparent px-1.5 text-[11px] tabular-nums text-muted transition hover:bg-soft hover:text-ink"
                  >
                    <RotateCcw size={11} />
                    <span>{Math.round(zoom * 100)}%</span>
                  </button>
                  <button
                    type="button"
                    title="放大画布"
                    onClick={() => adjustZoom(0.2)}
                    className="grid size-7 cursor-pointer place-items-center rounded-md border-0 bg-transparent text-muted transition hover:bg-soft hover:text-ink"
                  >
                    <Plus size={13} />
                  </button>
                </div>
              )}

              <RadixDialog.Close asChild>
                <button
                  type="button"
                  title="关闭用户引用图"
                  className="grid size-8 cursor-pointer place-items-center rounded-lg border-0 bg-transparent text-muted transition hover:bg-soft hover:text-ink"
                >
                  <X size={16} />
                </button>
              </RadixDialog.Close>
            </div>
          </header>

          <div
            ref={canvasRef}
            className="relative h-[min(68vh,560px)] w-full select-none overflow-hidden bg-paper"
            onDoubleClick={(event) => {
              if ((event.target as Element).closest('[data-user-graph-node]')) return
              resetView()
            }}
            onPointerDown={(event) => {
              if (event.button !== 0 || layout.nodes.length === 0) return
              dragRef.current = {
                active: true,
                moved: false,
                startX: event.clientX,
                startY: event.clientY,
                baseX: pan.x,
                baseY: pan.y,
              }
            }}
            onPointerMove={(event) => {
              if (!dragRef.current.active) return
              const dx = event.clientX - dragRef.current.startX
              const dy = event.clientY - dragRef.current.startY
              if (Math.abs(dx) > 5 || Math.abs(dy) > 5) {
                dragRef.current.moved = true
              }
              if (dragRef.current.moved) {
                setPan({ x: dragRef.current.baseX + dx, y: dragRef.current.baseY + dy })
              }
            }}
            onPointerUp={() => { dragRef.current.active = false }}
            onPointerLeave={() => {
              dragRef.current.active = false
              setHoveredId(null)
            }}
          >
            {remote && graphQuery.isLoading ? (
              <div className="grid h-full place-items-center text-xs text-muted">正在生成全站用户引用图…</div>
            ) : remote && graphQuery.isError ? (
              <div className="grid h-full place-items-center p-6 text-center">
                <EmptyState
                  compact
                  title="用户引用图加载失败"
                  description={graphQuery.error instanceof Error ? graphQuery.error.message : '请稍后重试'}
                  action={(
                    <button type="button" className="quiet-button mt-1 text-xs" onClick={() => { void graphQuery.refetch() }}>
                      重新加载
                    </button>
                  )}
                />
              </div>
            ) : layout.nodes.length === 0 ? (
              <div className="grid h-full place-items-center p-6 text-center">
                <EmptyState
                  compact
                  title="社区用户图谱尚未形成"
                  description="当作者们发布公开观点并开始互相引用后，这里会按被引用热度呈现社区作者星图。"
                />
              </div>
            ) : (
              <DiscoveryUserGraphCanvas
                layout={layout}
                pan={pan}
                zoom={zoom}
                hoveredId={hoveredId}
                hoveredNeighbors={hoveredNeighbors}
                failedAvatars={failedAvatars}
                onHoverChange={setHoveredId}
                onSelectNode={navigateToProfile}
                onAvatarError={(uuid) => setFailedAvatars((curr) => ({ ...curr, [uuid]: true }))}
              />
            )}

            {layout.nodes.length > 0 && (
              <DiscoveryUserGraphHoverCard hoveredNode={hoveredNode} connections={hoveredConnections} />
            )}
          </div>
        </RadixDialog.Content>
      </RadixDialog.Portal>
    </RadixDialog.Root>
  )
}
