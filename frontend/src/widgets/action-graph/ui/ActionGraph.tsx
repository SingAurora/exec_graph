import { useEffect, useId, useMemo, useRef, useState, type FocusEvent, type MouseEvent, type ReactNode } from 'react'
import cytoscape, { type Core } from 'cytoscape'
import { GitBranch, LocateFixed, Minus, Pin, Plus, Scan, Target, Waypoints, X } from 'lucide-react'
import type { ActionNode } from '../../../entities/action/model/types'
import { getActionContextIds, getActionParentUuids } from '../../../entities/action/lib/graph'
import { ActionGraphLegendHover } from '../../../entities/action/ui/ActionGraphLegend'
import type { UserProfile } from '../../../entities/profile/model/types'
import { Avatar } from '../../../shared/ui/Avatar'
import { GraphBackground } from '../../../shared/ui/graph-background/GraphBackground'
import type { GraphBackgroundPreferences } from '../../../shared/ui/graph-background/model'
import { createActionLayout, type CitationTier } from '../lib/layout'
import { computeProblemHighlightSets, type ProblemGraphHighlight } from '../lib/problemHighlight'
import { getDoubtEdgeMarkers, getEdgeHitPaths, getExceptionEdgeMarkers, getSatisfiedEdgeMarkers, type EdgeHitPath, type EdgeMarker } from '../lib/edgeGeometry'
import { GRAPH_ZOOM } from '../lib/viewport'
import { useGraphViewport } from '../model/useGraphViewport'
import { createGraphStyles } from './graphStyles'
import { useGraphPalette } from './useGraphPalette'
import { GraphTooltip, type GraphHover } from './GraphTooltip'
import './action-graph.css'

type Props = {
  actions: ActionNode[]
  highlightedPath: ActionNode[]
  problemHighlight?: ProblemGraphHighlight | null
  users: UserProfile[]
  selectedId?: string
  hoveredNodeUuid?: string | null
  background: GraphBackgroundPreferences
  active?: boolean
  focusRequest?: number
  locateRequest?: number
  detailsVisible?: boolean
  extraControls?: ReactNode
  onSelect: (id: string) => void
  onClearHighlight: () => void
}

/** Cytoscape 引文节点图：虚线与徽标表示观点引用立场；React 管理交互节点、工具栏与左下角悬浮图例。 */
export function ActionGraph({ actions, highlightedPath, problemHighlight = null, users, selectedId, hoveredNodeUuid = null, background, active = true, focusRequest = 0, locateRequest = 0, detailsVisible = true, extraControls, onSelect, onClearHighlight }: Props) {
  const container = useRef<HTMLDivElement>(null)
  const targets = useRef<HTMLDivElement>(null)
  const graphRef = useRef<Core | null>(null)
  const tooltipId = useId()
  const [hover, setHover] = useState<GraphHover | null>(null)
  const [hitPaths, setHitPaths] = useState<EdgeHitPath[]>([])
  const [satisfiedMarkers, setSatisfiedMarkers] = useState<EdgeMarker[]>([])
  const [exceptionMarkers, setExceptionMarkers] = useState<EdgeMarker[]>([])
  const [doubtMarkers, setDoubtMarkers] = useState<EdgeMarker[]>([])
  // 高亮和选择只改样式；布局仅随行动数据变化，避免点击节点时整个图重新排列。
  const layout = useMemo(() => createActionLayout(actions, []), [actions])
  const graphNodeIds = useMemo(() => new Set(actions.map((node) => node.uuid)), [actions])
  const problemSets = useMemo(
    () => computeProblemHighlightSets(
      selectedId ? null : problemHighlight,
      graphNodeIds,
      layout.references.map((ref) => ({
        uuid: ref.uuid,
        sourceUuid: ref.source.uuid,
        targetUuid: ref.target.uuid,
      })),
    ),
    [selectedId, problemHighlight, graphNodeIds, layout.references],
  )
  const effectiveSelectedId = selectedId ?? problemSets.focusId
  const locateTrigger = `${focusRequest}:${locateRequest}`
  const [locatePulse, setLocatePulse] = useState<{ id: string; seq: number } | null>(() => (
    focusRequest + locateRequest > 0 && effectiveSelectedId
      ? { id: effectiveSelectedId, seq: 1 }
      : null
  ))
  const [lastLocateTrigger, setLastLocateTrigger] = useState(locateTrigger)
  if (locateTrigger !== lastLocateTrigger) {
    setLastLocateTrigger(locateTrigger)
    if (effectiveSelectedId) {
      setLocatePulse((prev) => ({ id: effectiveSelectedId, seq: (prev?.seq ?? 0) + 1 }))
    }
  }
  const highlightTip = highlightedPath.at(-1)
  const highlightContext = useMemo(
    () => (highlightTip ? getActionContextIds(actions, highlightTip.uuid) : undefined),
    [actions, highlightTip],
  )
  const userById = useMemo(() => new Map(users.map((user) => [user.uuid, user])), [users])
  const referenceById = useMemo(() => new Map(layout.references.map((reference) => [reference.uuid, reference])), [layout])
  const palette = useGraphPalette()
  const hoveredNode = hover?.kind === 'node' ? actions.find((node) => node.uuid === hover.id) : undefined
  const hoveredReference = hover?.kind === 'reference' ? referenceById.get(hover.id) : undefined
  const selectedNode = useMemo(
    () => (selectedId ? actions.find((node) => node.uuid === selectedId) : undefined),
    [actions, selectedId],
  )
  const directSourceIds = useMemo(
    () => new Set(selectedNode ? getActionParentUuids(selectedNode) : []),
    [selectedNode],
  )
  const directChildIds = useMemo(() => {
    const ids = new Set<string>()
    if (!selectedNode) return ids
    for (const reference of layout.references) {
      if (reference.source.uuid === selectedNode.uuid) ids.add(reference.target.uuid)
    }
    return ids
  }, [layout.references, selectedNode])
  const activeNodeIds = useMemo(() => {
    const ids = new Set(directSourceIds)
    for (const id of directChildIds) ids.add(id)
    if (selectedNode) ids.add(selectedNode.uuid)
    return ids
  }, [directSourceIds, directChildIds, selectedNode])
  const outsideEdgeIds = useMemo(() => {
    if (!selectedId && problemSets.active) return problemSets.outsideEdgeIds
    const ids = new Set<string>()
    if (!highlightContext) return ids
    for (const reference of layout.references) {
      const inContext = highlightContext.has(reference.source.uuid) && highlightContext.has(reference.target.uuid)
      const isDirectLink = Boolean(selectedNode && (reference.target.uuid === selectedNode.uuid || reference.source.uuid === selectedNode.uuid))
      if (!inContext && !isDirectLink) ids.add(reference.uuid)
    }
    return ids
  }, [selectedId, problemSets, highlightContext, layout.references, selectedNode])

  useEffect(() => {
    // Cytoscape 直接管理画布 DOM，放入 effect 创建；清理时销毁实例，避免重复监听和资源泄漏。
    if (!container.current) return
    const graph = cytoscape({
      container: container.current,
      elements: layout.elements.map((element) => ({ ...element, position: layout.positions.get(element.data.id!) })),
      layout: { name: 'preset', fit: false }, style: [],
      zoom: 1, minZoom: GRAPH_ZOOM.min, maxZoom: GRAPH_ZOOM.max, pan: { x: 0, y: 0 },
      userZoomingEnabled: true, userPanningEnabled: true, boxSelectionEnabled: false,
      autoungrabify: true, autounselectify: true,
    })
    graphRef.current = graph
    return () => { graphRef.current = null; graph.destroy() }
  }, [layout])

  useEffect(() => {
    const graph = graphRef.current
    if (!graph) return
    graph.style(createGraphStyles(palette))
    setHitPaths(getEdgeHitPaths(graph))
    setSatisfiedMarkers(getSatisfiedEdgeMarkers(graph))
    setExceptionMarkers(getExceptionEdgeMarkers(graph))
    setDoubtMarkers(getDoubtEdgeMarkers(graph))
  }, [palette, layout])

  const { zoom, changeZoom, locate, fit } = useGraphViewport({ graphRef, container, targets, active,
    focusId: effectiveSelectedId, selectionId: effectiveSelectedId,
    focusRequest, locateRequest, generation: layout, onMove: () => setHover(null) })

  useEffect(() => {
    const graph = graphRef.current
    if (!graph || !active) return
    const contextId = highlightTip?.uuid
    const context = highlightContext ?? new Set<string>()
    const pathIds = new Set(highlightedPath.map((node) => node.uuid))
    // 批量更新视觉类：支持观点链路高亮与问题回答演进三层高亮。
    graph.batch(() => {
      graph.elements().removeClass('active source downstream outside main context related')
      if (!selectedId && problemSets.active) {
        graph.nodes().forEach((node) => {
          const id = node.id()
          if (problemSets.answerIds.has(id)) {
            node.addClass('main source')
          } else if (problemSets.upstreamContextIds.has(id)) {
            node.addClass('context')
          } else {
            node.addClass('outside')
          }
        })
        graph.edges().forEach((edge) => {
          const id = edge.id()
          if (problemSets.internalEdgeIds.has(id)) edge.addClass('related')
          else if (problemSets.contextEdgeIds.has(id)) edge.addClass('context')
          else edge.addClass('outside')
        })
        if (problemSets.focusId) graph.getElementById(problemSets.focusId).addClass('active')
        return
      }
      graph.nodes().forEach((node) => {
        if (pathIds.has(node.id())) node.addClass('main')
        else if (context.has(node.id())) node.addClass('context')
        if (directSourceIds.has(node.id())) node.addClass('source')
        if (directChildIds.has(node.id())) node.addClass('downstream')
        if (contextId && !context.has(node.id()) && !activeNodeIds.has(node.id())) node.addClass('outside')
      })
      graph.edges().forEach((edge) => {
        const sourceUuid = edge.source().id()
        const targetUuid = edge.target().id()
        if (pathIds.has(sourceUuid) && pathIds.has(targetUuid) && !edge.hasClass('incorporated')) edge.addClass('main')
        else if (context.has(sourceUuid) && context.has(targetUuid)) edge.addClass('context')
        if (selectedNode && (targetUuid === selectedNode.uuid || sourceUuid === selectedNode.uuid)) edge.addClass('related')
        if (outsideEdgeIds.has(edge.id())) edge.addClass('outside')
      })
      if (selectedId) graph.getElementById(selectedId).addClass('active')
    })
  }, [selectedId, selectedNode, directSourceIds, directChildIds, activeNodeIds, outsideEdgeIds, layout, palette, active, highlightedPath, highlightTip, highlightContext, problemSets])

  useEffect(() => {
    const graph = graphRef.current
    if (!graph) return
    graph.batch(() => {
      graph.elements().removeClass('inspected list-hovered')
      if (hover) {
        const element = graph.getElementById(hover.id)
        if (hover.kind === 'reference') element.addClass('inspected')
        else element.connectedEdges().addClass('inspected')
      }
      if (hoveredNodeUuid) {
        const element = graph.getElementById(hoveredNodeUuid)
        if (element.length) {
          element.addClass('list-hovered')
          element.connectedEdges().addClass('inspected')
        }
      }
    })
  }, [hover, hoveredNodeUuid, layout, palette])

  function showHover(kind: GraphHover['kind'], id: string, event: MouseEvent<Element> | FocusEvent<Element>) {
    const rect = event.currentTarget.getBoundingClientRect()
    const graphRect = container.current?.getBoundingClientRect()
    setHover({ kind, id, left: graphRect?.right ?? rect.right,
      top: 'clientY' in event ? event.clientY : rect.top + rect.height / 2 })
  }

  function selectNode(id: string) { setHover(null); setLocatePulse(null); onSelect(id) }
  function locateNode(id?: string) {
    locate(id)
    if (id) setLocatePulse((prev) => ({ id, seq: (prev?.seq ?? 0) + 1 }))
    setHover(null)
  }
  function focusHighlightTip(id: string) {
    onSelect(id)
    locateNode(id)
  }

  const highlightTipLabel = highlightTip ? (highlightTip.expressionTitle?.trim() || highlightTip.title?.trim() || '当前观点') : ''

  return (
    <aside className={`action-graph-panel ${detailsVisible ? '' : 'border-r-0'}`}>
      <header className="action-graph-heading"><div><h3><Waypoints size={16} />节点关系</h3></div>
      </header>
      <div className="action-graph-toolbar">
      {highlightTip ? <div className="action-graph-highlight max-w-[60%]">
        <button
          className="inline-flex min-w-0 items-center gap-1.5 border-0 bg-transparent p-0 text-signal hover:underline"
          type="button"
          title={`回到并定位：${highlightTipLabel}`}
          onClick={() => focusHighlightTip(highlightTip.uuid)}
        >
          <GitBranch size={14} className="shrink-0" />
          <span className="truncate">{highlightTipLabel}</span>
        </button>
        <div className="flex shrink-0 items-center gap-1">
          <button className="action-graph-icon-button border-0 text-signal" type="button" title="定位当前观点" onClick={() => focusHighlightTip(highlightTip.uuid)}><LocateFixed size={15} /></button>
          <button className="action-graph-icon-button border-0 text-signal" type="button" title="取消链路高亮" onClick={() => { setHover(null); onClearHighlight() }}><X size={15} /></button>
        </div>
      </div> : problemHighlight ? <div className="action-graph-highlight max-w-[64%]" data-problem-graph-highlight={problemHighlight.problemUuid}>
        <span className="inline-flex min-w-0 items-center gap-1.5 text-signal" title={problemHighlight.title}>
          <Target size={14} className="shrink-0" />
          <span className="truncate">{problemHighlight.title}</span>
          <span className="shrink-0 text-[11px] tabular-nums opacity-75">· {problemSets.answerIds.size} 条回答</span>
        </span>
        <div className="flex shrink-0 items-center gap-1">
          {problemSets.focusId && (
            <button
              className="action-graph-icon-button border-0 text-signal"
              type="button"
              title={problemHighlight.kind === 'discuss' ? '定位最新回答' : '定位当前最佳回答'}
              onClick={() => locateNode(problemSets.focusId)}
            >
              <LocateFixed size={15} />
            </button>
          )}
          <button className="action-graph-icon-button border-0 text-signal" type="button" title="退出问题高亮" onClick={() => { setHover(null); onClearHighlight() }}><X size={15} /></button>
        </div>
      </div> : <span className="text-xs tabular-nums text-muted">{actions.length} 条观点 · {layout.references.length} 条引用</span>}
      <div className="action-graph-zoom-controls">
        <button className="action-graph-icon-button" type="button" title="缩小画布" disabled={zoom <= GRAPH_ZOOM.min} onClick={() => changeZoom(-1)}><Minus size={14} /></button>
        <output className="action-graph-zoom-value">{Math.round(zoom * 100)}%</output>
        <button className="action-graph-icon-button" type="button" title="放大画布" disabled={zoom >= GRAPH_ZOOM.max} onClick={() => changeZoom(1)}><Plus size={14} /></button>
        <button className="action-graph-icon-button" type="button" title="适应画布" onClick={fit}><Scan size={14} /></button>
        {extraControls}
      </div>
      </div>
      <div className="action-graph-viewport" tabIndex={0} onKeyDown={(event) => {
        if (event.target !== event.currentTarget) return
        const graph = graphRef.current
        if (!graph) return
        const movement: Record<string, { x: number; y: number }> = { ArrowUp: { x: 0, y: 48 }, ArrowDown: { x: 0, y: -48 }, ArrowLeft: { x: 48, y: 0 }, ArrowRight: { x: -48, y: 0 } }
        if (movement[event.key]) { event.preventDefault(); graph.panBy(movement[event.key]) }
        else if (event.key === '+' || event.key === '=') { event.preventDefault(); changeZoom(1) }
        else if (event.key === '-') { event.preventDefault(); changeZoom(-1) }
        else if (event.key === '0') { event.preventDefault(); fit() }
      }}>
          <GraphBackground preferences={background} />
          {/* Cytoscape 会注入 relative 定位，这里显式保持画布绝对定位，避免改变容器布局。 */}
          <div className="action-graph-surface" style={{ position: 'absolute' }} ref={container} />
        <div className="action-graph-targets" ref={targets} style={{ width: layout.width, height: layout.height }}>
          <svg className="action-graph-edge-targets" width={layout.width} height={layout.height}>
            {hitPaths.map((edge) => (
              <path key={edge.id} d={edge.path} tabIndex={0}
                onMouseEnter={(event) => showHover('reference', edge.id, event)} onMouseLeave={() => setHover(null)}
                onFocus={(event) => showHover('reference', edge.id, event)} onBlur={() => setHover(null)} />
            ))}
            {satisfiedMarkers.map(({ id, x, y }) => (
              <g key={id} transform={`translate(${x} ${y})`} opacity={outsideEdgeIds.has(id) ? 0.25 : 1} pointerEvents="none">
                <circle r="8" fill="var(--surface)" stroke="var(--adopt)" strokeWidth="1.5" />
                <path d="M-4 0 L-1 3 L5 -4" fill="none" stroke="var(--adopt)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              </g>
            ))}
            {doubtMarkers.map(({ id, x, y }) => (
              <g key={`doubt-${id}`} transform={`translate(${x} ${y})`} opacity={outsideEdgeIds.has(id) ? 0.25 : 1} pointerEvents="none">
                <circle r="8" fill="var(--surface)" stroke="var(--warning)" strokeWidth="1.5" />
                <path d="M-2 -4 C-2 -7 4 -7 4 -3 C4 -1 1 0 1 2 M1 5 L1 6" fill="none" stroke="var(--warning)" strokeWidth="1.8" strokeLinecap="round" />
              </g>
            ))}
            {exceptionMarkers.map(({ id, x, y }) => (
              <g key={`exception-${id}`} transform={`translate(${x} ${y})`} opacity={outsideEdgeIds.has(id) ? 0.25 : 1} pointerEvents="none">
                <circle r="8" fill="var(--surface)" stroke="var(--coral)" strokeWidth="1.5" />
                <path d="M-3.5 -3.5 L3.5 3.5 M3.5 -3.5 L-3.5 3.5" fill="none" stroke="var(--coral)" strokeWidth="2" strokeLinecap="round" />
              </g>
            ))}
          </svg>
          {[...actions].sort((a, b) => b.number - a.number).map((node) => {
            const position = layout.positions.get(node.uuid)!
            const author = userById.get(node.authorUuid) ?? node.author
            const authorName = author?.name || node.authorUuid
            const isListHovered = hoveredNodeUuid === node.uuid
            const outside = Boolean(
              !selectedId && problemSets.active
                ? (!problemSets.answerIds.has(node.uuid) && !problemSets.upstreamContextIds.has(node.uuid) && !isListHovered)
                : (highlightContext && !highlightContext.has(node.uuid) && !activeNodeIds.has(node.uuid) && !isListHovered),
            )
            return (
              <ActionGraphNodeButton
                key={node.uuid}
                node={node}
                author={author}
                authorName={authorName}
                citationTier={layout.citationTiers.get(node.uuid) ?? 0}
                isHighlightTip={(highlightTip?.uuid ?? problemSets.focusId) === node.uuid}
                isListHovered={isListHovered}
                selected={node.uuid === effectiveSelectedId}
                locatePulseSeq={locatePulse?.id === node.uuid ? locatePulse.seq : 0}
                outside={outside}
                left={position.x}
                top={position.y}
                onSelect={selectNode}
                onShowHover={showHover}
                onHideHover={() => setHover(null)}
              />
            )
          })}
        </div>
        <ActionGraphLegendHover />
      </div>
      {hover && (
        <GraphTooltip
          id={tooltipId}
          hover={hover}
          node={hoveredNode}
          reference={hoveredReference}
          users={userById}
          citedByCount={hoveredNode ? (layout.citedByCounts.get(hoveredNode.uuid) ?? 0) : 0}
        />
      )}
    </aside>
  )
}

const citationTierAvatarSize: Record<CitationTier, 'compact' | 'small' | 'medium'> = {
  0: 'compact',
  1: 'small',
  2: 'medium',
}

/** 画布节点交互按钮：按相对被引用分档展示三档尺寸的圆形作者头像，右下角按需标出钉住的链路锚点。 */
export function ActionGraphNodeButton({
  node,
  author,
  authorName,
  citationTier = 0,
  isHighlightTip,
  isListHovered,
  selected,
  locatePulseSeq = 0,
  outside,
  left,
  top,
  onSelect,
  onShowHover,
  onHideHover,
}: {
  node: ActionNode
  author?: UserProfile
  authorName: string
  citationTier?: CitationTier
  isHighlightTip?: boolean
  isListHovered?: boolean
  selected?: boolean
  locatePulseSeq?: number
  outside?: boolean
  left: number
  top: number
  onSelect: (id: string) => void
  onShowHover: (kind: GraphHover['kind'], id: string, event: MouseEvent<Element> | FocusEvent<Element>) => void
  onHideHover: () => void
}) {
  return (
    <button
      className="action-graph-node-target"
      style={{ left, top }}
      type="button"
      data-action-id={node.uuid}
      data-citation-tier={citationTier}
      data-highlight-tip={isHighlightTip ? 'true' : undefined}
      data-list-hovered={isListHovered ? 'true' : undefined}
      data-selected={selected ? 'true' : undefined}
      data-outside={outside ? 'true' : undefined}
      onClick={() => onSelect(node.uuid)}
      onMouseEnter={(event) => onShowHover('node', node.uuid, event)}
      onMouseLeave={onHideHover}
      onFocus={(event) => onShowHover('node', node.uuid, event)}
      onBlur={onHideHover}
    >
      {locatePulseSeq > 0 && (
        <span key={locatePulseSeq} className="action-graph-locate-pulse" data-locate-pulse={node.uuid} />
      )}
      <Avatar profile={author} label={authorName} size={citationTierAvatarSize[citationTier]} shape="circle" />
      {isHighlightTip && (
        <span
          className="pointer-events-none absolute -bottom-0.5 -right-0.5 inline-flex size-3.5 items-center justify-center rounded-full border border-line bg-surface text-ink shadow-[0_0_0_1px_var(--surface)]"
          data-highlight-tip-badge={node.uuid}
        >
          <Pin size={9} strokeWidth={2.3} />
        </span>
      )}
    </button>
  )
}
