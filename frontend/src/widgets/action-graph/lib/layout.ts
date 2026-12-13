import cytoscape, { type ElementDefinition, type Position } from 'cytoscape'
import dagre from 'cytoscape-dagre'
import type { ActionNode } from '../../../entities/expression/model/node-types'
import { getActionReferences, type ActionReference } from '../../../entities/expression/lib/references'
import { getActionLevels } from '../../../entities/expression/lib/levels'
import { getActionContextIds } from '../../../entities/expression/lib/graph'

cytoscape.use(dagre)

/** 窄图时的最小画布宽度；分支增多时按实际节点间距横向舒展，避免拥挤。 */
export const GRAPH_WIDTH = 340
const PADDING = 46
const ROW_GAP = 64
const NODE_SEP = 48

/** 相对被引用层级：0=未被引用的普通节点，1=中等引用，2=全图相对高引用的核心枢纽节点。 */
export type CitationTier = 0 | 1 | 2

/** 按当前图内最高被引用次数计算相对分档，确保小图和大图都能自然拉出视觉层次。 */
export function computeCitationTier(count: number, maxCited: number): CitationTier {
  if (count <= 0 || maxCited <= 0) return 0
  if (maxCited === 1) return 1
  const highThreshold = Math.max(2, Math.ceil(maxCited * 0.6))
  return count >= highThreshold ? 2 : 1
}

/** 布局结果包含坐标、自适应尺寸、层级、相对引用分档和引用关系，不混入悬浮或选中状态。 */
export type ActionGraphLayout = {
  elements: ElementDefinition[]
  positions: Map<string, Position>
  levels: Map<string, number>
  references: ActionReference[]
  citedByCounts: Map<string, number>
  citationTiers: Map<string, CitationTier>
  width: number
  height: number
}

/** 使用 Dagre 计算引文网络拓扑布局，旧来源在下、新观点在上；分支增多时保留自然水平间距。 */
export function createActionLayout(actions: ActionNode[], mainPath: ActionNode[]): ActionGraphLayout {
  const references = getActionReferences(actions)
  const levels = getActionLevels(actions)
  const citedByCounts = new Map<string, number>()
  const citationTiers = new Map<string, CitationTier>()
  if (!actions.length) {
    return { elements: [], positions: new Map(), levels, references, citedByCounts, citationTiers, width: GRAPH_WIDTH, height: 460 }
  }

  for (const reference of references) {
    citedByCounts.set(reference.source.uuid, (citedByCounts.get(reference.source.uuid) ?? 0) + 1)
  }
  let maxCited = 0
  for (const node of actions) {
    const count = Math.max(node.citationCount ?? 0, citedByCounts.get(node.uuid) ?? 0)
    citedByCounts.set(node.uuid, count)
    if (count > maxCited) maxCited = count
  }
  for (const node of actions) {
    citationTiers.set(node.uuid, computeCitationTier(citedByCounts.get(node.uuid) ?? 0, maxCited))
  }

  const mainIds = new Set(mainPath.map((node) => node.uuid))
  const tip = mainPath.at(-1)
  const contextIds = tip ? getActionContextIds(actions, tip.uuid) : new Set<string>()
  const elements: ElementDefinition[] = [...actions].sort((a, b) => b.number - a.number).map((node) => {
    const tier = citationTiers.get(node.uuid) ?? 0
    const classes = [
      mainIds.has(node.uuid) ? 'main' : contextIds.has(node.uuid) ? 'context' : 'branch',
      `tier-${tier}`,
    ]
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

  // headless 实例按三档真实节点直径计算坐标，确保核心大节点周边有充足呼吸空间。
  const graph = cytoscape({
    headless: true,
    styleEnabled: true,
    elements,
    style: [
      { selector: 'node', style: { width: 36, height: 36 } },
      { selector: 'node.tier-1', style: { width: 42, height: 42 } },
      { selector: 'node.tier-2', style: { width: 52, height: 52 } },
    ],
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
      citationTiers,
      width,
      height: Math.max(460, ...[...positions.values()].map((p) => p.y + PADDING)),
    }
  } finally { graph.destroy() }
}
