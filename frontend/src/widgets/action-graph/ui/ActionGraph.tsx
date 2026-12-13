import { useEffect, useId, useMemo, useRef, useState, type FocusEvent, type MouseEvent, type ReactNode } from 'react'
import cytoscape, { type Core } from 'cytoscape'
import { Waypoints } from 'lucide-react'
import type { ActionNode } from '../../../entities/expression/model/node-types'
import { getActionParentUuids } from '../../../entities/expression/lib/graph'
import { ActionGraphLegendHover } from '../../../entities/graph/ui/ActionGraphLegend'
import type { UserProfile } from '../../../entities/profile/model/types'
import { GraphBackground } from '../../../shared/ui/graph-background/GraphBackground'
import type { GraphBackgroundPreferences } from '../../../shared/ui/graph-background/model'
import { createActionLayout } from '../lib/layout'
import { computeProblemHighlightSets, type ProblemGraphHighlight } from '../lib/problemHighlight'
import { getDoubtEdgeMarkers, getEdgeHitPaths, getExceptionEdgeMarkers, getSatisfiedEdgeMarkers, type EdgeHitPath, type EdgeMarker } from '../lib/edgeGeometry'
import { GRAPH_ZOOM } from '../lib/viewport'
import { useGraphViewport } from '../model/useGraphViewport'
import { createGraphStyles } from './graphStyles'
import { useGraphPalette } from './useGraphPalette'
import { GraphTooltip, type GraphHover } from './GraphTooltip'
import { ActionGraphNodeButton } from './ActionGraphNodeButton'
import { ActionGraphToolbar } from './ActionGraphToolbar'
import './action-graph.css'

export { ActionGraphNodeButton }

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

  const layout = useMemo(() => createActionLayout(actions, []), [actions])
  const graphNodeIds = useMemo(() => new Set(actions.map((node) => node.uuid)), [actions])
  const problemSets = useMemo(
    () => computeProblemHighlightSets(
      selectedId ? null : problemHighlight,
      graphNodeIds,
      layout.references.map((ref) => ({ uuid: ref.uuid, sourceUuid: ref.source.uuid, targetUuid: ref.target.uuid })),
    ),
    [selectedId, problemHighlight, graphNodeIds, layout.references],
  )
  const effectiveSelectedId = selectedId ?? problemSets.focusId
  const locateTrigger = `${focusRequest}:${locateRequest}`
  const [locatePulse, setLocatePulse] = useState<{ id: string; seq: number } | null>(() => (
    focusRequest + locateRequest > 0 && effectiveSelectedId ? { id: effectiveSelectedId, seq: 1 } : null
  ))
  const [lastLocateTrigger, setLastLocateTrigger] = useState(locateTrigger)
  if (locateTrigger !== lastLocateTrigger) {
    setLastLocateTrigger(locateTrigger)
    if (effectiveSelectedId) setLocatePulse((prev) => ({ id: effectiveSelectedId, seq: (prev?.seq ?? 0) + 1 }))
  }

  const highlightTip = highlightedPath.at(-1)
  const userById = useMemo(() => new Map(users.map((user) => [user.uuid, user])), [users])
  const referenceById = useMemo(() => new Map(layout.references.map((reference) => [reference.uuid, reference])), [layout])
  const palette = useGraphPalette()
  const hoveredNode = hover?.kind === 'node' ? actions.find((node) => node.uuid === hover.id) : undefined
  const hoveredReference = hover?.kind === 'reference' ? referenceById.get(hover.id) : undefined
  const selectedNode = useMemo(() => (selectedId ? actions.find((node) => node.uuid === selectedId) : undefined), [actions, selectedId])
  const focusExprNode = selectedNode ?? highlightTip
  const directSourceIds = useMemo(() => new Set(focusExprNode ? getActionParentUuids(focusExprNode) : []), [focusExprNode])
  const directChildIds = useMemo(() => {
    const ids = new Set<string>()
    if (!focusExprNode) return ids
    for (const reference of layout.references) {
      if (reference.source.uuid === focusExprNode.uuid && reference.target.uuid !== focusExprNode.uuid) ids.add(reference.target.uuid)
    }
    return ids
  }, [layout.references, focusExprNode])
  const expressionHighlightIds = useMemo(() => {
    const ids = new Set<string>()
    if (!focusExprNode) return ids
    ids.add(focusExprNode.uuid)
    for (const id of directSourceIds) ids.add(id)
    for (const id of directChildIds) ids.add(id)
    return ids
  }, [focusExprNode, directSourceIds, directChildIds])
  const outsideEdgeIds = useMemo(() => {
    if (!selectedId && problemSets.active) return problemSets.outsideEdgeIds
    const ids = new Set<string>()
    if (!focusExprNode) return ids
    for (const reference of layout.references) {
      if (reference.target.uuid !== focusExprNode.uuid && reference.source.uuid !== focusExprNode.uuid) ids.add(reference.uuid)
    }
    return ids
  }, [selectedId, problemSets, focusExprNode, layout.references])

  useEffect(() => {
    if (!container.current) return
    const graph = cytoscape({
      container: container.current,
      elements: layout.elements.map((element) => ({ ...element, position: layout.positions.get(element.data.id!) })),
      layout: { name: 'preset', fit: false },
      style: [],
      zoom: 1,
      minZoom: GRAPH_ZOOM.min,
      maxZoom: GRAPH_ZOOM.max,
      pan: { x: 0, y: 0 },
      userZoomingEnabled: true,
      userPanningEnabled: true,
      boxSelectionEnabled: false,
      autoungrabify: true,
      autounselectify: true,
    })
    graphRef.current = graph
    return () => {
      graphRef.current = null
      graph.destroy()
    }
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

  const { zoom, changeZoom, locate, fit } = useGraphViewport({
    graphRef,
    container,
    targets,
    active,
    focusId: effectiveSelectedId,
    selectionId: effectiveSelectedId,
    focusRequest,
    locateRequest,
    generation: layout,
    onMove: () => setHover(null),
  })

  useEffect(() => {
    const graph = graphRef.current
    if (!graph || !active) return
    graph.batch(() => {
      graph.elements().removeClass('active source downstream outside main context related')
      if (!selectedId && problemSets.active) {
        graph.nodes().forEach((node) => {
          const id = node.id()
          if (problemSets.answerIds.has(id)) node.addClass('main source')
          else if (problemSets.upstreamContextIds.has(id)) node.addClass('context')
          else node.addClass('outside')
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
      if (!focusExprNode) return
      graph.nodes().forEach((node) => {
        const id = node.id()
        if (id === focusExprNode.uuid) {
          node.addClass('main active')
          return
        }
        const isSource = directSourceIds.has(id)
        const isChild = directChildIds.has(id)
        if (isSource) node.addClass('main source')
        if (isChild) node.addClass('downstream')
        if (!isSource && !isChild) node.addClass('outside')
      })
      graph.edges().forEach((edge) => {
        const isDirect = edge.target().id() === focusExprNode.uuid || edge.source().id() === focusExprNode.uuid
        edge.addClass(isDirect ? 'related' : 'outside')
      })
    })
  }, [selectedId, focusExprNode, directSourceIds, directChildIds, layout, palette, active, problemSets])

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
    setHover({
      kind,
      id,
      left: graphRect?.right ?? rect.right,
      top: 'clientY' in event ? event.clientY : rect.top + rect.height / 2,
    })
  }

  function selectNode(id: string) {
    setHover(null)
    setLocatePulse(null)
    onSelect(id)
  }
  function locateNode(id?: string) {
    locate(id)
    if (id) setLocatePulse((prev) => ({ id, seq: (prev?.seq ?? 0) + 1 }))
    setHover(null)
  }
  function focusHighlightTip(id: string) {
    onSelect(id)
    locateNode(id)
  }

  return (
    <aside className={`action-graph-panel ${detailsVisible ? '' : 'border-r-0'}`}>
      <header className="action-graph-heading">
        <div><h3><Waypoints size={16} />节点关系</h3></div>
      </header>
      <ActionGraphToolbar
        highlightTip={highlightTip}
        problemHighlight={problemHighlight}
        problemAnswerCount={problemSets.answerIds.size}
        problemFocusId={problemSets.focusId}
        actionCount={actions.length}
        referenceCount={layout.references.length}
        zoom={zoom}
        extraControls={extraControls}
        onFocusHighlightTip={focusHighlightTip}
        onLocateNode={locateNode}
        onClearHighlight={() => { setHover(null); onClearHighlight() }}
        onChangeZoom={changeZoom}
        onFit={fit}
      />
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
                : (focusExprNode && !expressionHighlightIds.has(node.uuid) && !isListHovered),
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
