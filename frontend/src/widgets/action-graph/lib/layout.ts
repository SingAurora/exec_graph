import cytoscape, { type ElementDefinition, type Position } from 'cytoscape'
import dagre from 'cytoscape-dagre'
import type { ActionNode } from '../../../entities/action/model/types'
import { getActionReferences, type ActionReference } from '../../../entities/action/lib/references'
import { getActionLevels } from '../../../entities/action/lib/levels'
import { getActionContextIds } from '../../../entities/action/lib/graph'

cytoscape.use(dagre)

/** 窄图时的最小画布宽度；分支增多时按实际节点间距横向舒展，避免拥挤。 */
export const GRAPH_WIDTH = 340
/** 被引用达到该次数的观点视为核心枢纽节点，在画布上给予轻微视觉强调。 */
export const HUB_CITATION_THRESHOLD = 2
const PADDING = 44
const ROW_GAP = 62
const NODE_SEP = 46

/** 布局结果包含坐标、自适应尺寸、层级、被引用权重和引用关系，不混入悬浮或选中状态。 */
export type ActionGraphLayout = {
  elements: ElementDefinition[]
  positions: Map<string, Position>
  levels: Map<string, number>
  references: ActionReference[]
  citedByCounts: Map<string, number>
  hubIds: Set<string>
  width: number
  height: number
}

/** 使用 Dagre 计算引文网络拓扑布局，旧来源在下、新观点在上；分支增多时保留自然水平间距。 */
export function createActionLayout(actions: ActionNode[], mainPath: ActionNode[]): ActionGraphLayout {
  const references = getActionReferences(actions)
  const levels = getActionLevels(actions)
  const citedByCounts = new Map<string, number>()
  const hubIds = new Set<string>()
  if (!actions.length) {
    return { elements: [], positions: new Map(), levels, references, citedByCounts, hubIds, width: GRAPH_WIDTH, height: 460 }
  }

  for (const reference of references) {
    citedByCounts.set(reference.source.uuid, (citedByCounts.get(reference.source.uuid) ?? 0) + 1)
  }
  for (const node of actions) {
    const count = Math.max(node.citationCount ?? 0, citedByCounts.get(node.uuid) ?? 0)
    citedByCounts.set(node.uuid, count)
    if (count >= HUB_CITATION_THRESHOLD) hubIds.add(node.uuid)
  }

  const mainIds = new Set(mainPath.map((node) => node.uuid))
  const tip = mainPath.at(-1)
  const contextIds = tip ? getActionContextIds(actions, tip.uuid) : new Set<string>()
  const elements: ElementDefinition[] = [...actions].sort((a, b) => b.number - a.number).map((node) => {
    const classes = [mainIds.has(node.uuid) ? 'main' : contextIds.has(node.uuid) ? 'context' : 'branch']
    if (hubIds.has(node.uuid)) classes.push('hub')
    return {
      data: { id: node.uuid, code: node.code || String(node.number), number: String(node.number), level: String(levels.get(node.uuid)) },
      classes: classes.join(' '),
    }
  })
  for (const reference of references) {
    elements.push({
      data: { id: reference.uuid, source: reference.source.uuid, target: reference.target.uuid },
      classes: [
        reference.incorporated ? 'incorporated' : 'continuation',
        mainIds.has(reference.source.uuid) && mainIds.has(reference.target.uuid) && !reference.incorporated ? 'main'
          : contextIds.has(reference.source.uuid) && contextIds.has(reference.target.uuid) ? 'context' : 'branch',
        reference.isCitation ? reference.stance === 'adopt' ? 'satisfied' : reference.stance === 'reject' ? 'exception' : 'doubt' : '',
      ].filter(Boolean).join(' '),
    })
  }

  // headless 实例只计算坐标，不绑定 DOM；最终坐标交给可见画布使用，计算后立即销毁。
  const graph = cytoscape({
    headless: true,
    styleEnabled: true,
    elements,
    style: [{ selector: 'node', style: { width: 42, height: 42 } }],
  })
  try {
    const options: dagre.DagreLayoutOptions = {
      name: 'dagre',
      rankDir: 'TB',
      rankSep: ROW_GAP,
      nodeSep: NODE_SEP,
      edgeSep: 20,
      fit: false,
      animate: false,
      ranker: 'network-simplex',
    }
    graph.layout(options).run()
    const coordinates = graph.nodes().map((node) => node.position())
    const minX = Math.min(...coordinates.map((p) => p.x))
    const maxX = Math.max(...coordinates.map((p) => p.x))
    const maxY = Math.max(...coordinates.map((p) => p.y))
    const spanX = maxX - minX
    const width = Math.max(GRAPH_WIDTH, Math.ceil(spanX + PADDING * 2))
    const offsetX = (width - spanX) / 2 - minX
    const positions = new Map<string, Position>()
    graph.nodes().forEach((node) => {
      const p = node.position()
      positions.set(node.id(), {
        x: spanX === 0 ? width / 2 : p.x + offsetX,
        y: maxY - p.y + PADDING,
      })
    })
    return {
      elements,
      positions,
      levels,
      references,
      citedByCounts,
      hubIds,
      width,
      height: Math.max(460, ...[...positions.values()].map((p) => p.y + PADDING)),
    }
  } finally { graph.destroy() }
}
