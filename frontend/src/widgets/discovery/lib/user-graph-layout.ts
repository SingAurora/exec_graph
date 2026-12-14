import type { FeedUserGraphEdge, FeedUserGraphNode } from '../../../entities/profile/api/profiles'

export const USER_GRAPH_VIEW = {
  width: 920,
  height: 560,
  centerX: 460,
  centerY: 280,
} as const

export type UserGraphNodeTier = 'lead' | 'mid' | 'outer'

export type PositionedUserGraphNode = FeedUserGraphNode & {
  rank: number
  x: number
  y: number
  r: number
  prominence: number
  tier: UserGraphNodeTier
}

export type PositionedUserGraphEdge = FeedUserGraphEdge & {
  x1: number
  y1: number
  x2: number
  y2: number
  cx: number
  cy: number
  midX: number
  midY: number
  /** 两条圆外缘之间的可见弦长，用于判断是否留有足够空间展示中点数字胶囊 */
  visibleLength: number
  strokeWidth: number
  opacity: number
}

const GOLDEN_ANGLE = 2.399963229728653
const PAD_X = 56
const PAD_Y = 50

/**
 * 去中心化力导向网状布局：
 * - 不将任意单一作者硬锚定在中心，允许多组高被引枢纽与主题社区自然聚成网状星团；
 * - 保证相连节点间留出充裕的边长空间，避免连线与互引数字互相挤压；
 * - 收敛后自动将整体图谱质心对齐画布中心并等比适配可视区域。
 */
export function layoutDiscoveryUserGraph(
  rawNodes: readonly FeedUserGraphNode[],
  rawEdges: readonly FeedUserGraphEdge[],
): { nodes: PositionedUserGraphNode[]; edges: PositionedUserGraphEdge[] } {
  if (rawNodes.length === 0) {
    return { nodes: [], edges: [] }
  }

  const sorted = [...rawNodes].sort(
    (a, b) => b.citationCount - a.citationCount || b.expressionCount - a.expressionCount || a.uuid.localeCompare(b.uuid),
  )
  const maxCitations = sorted[0]?.citationCount ?? 0
  const maxExpressions = Math.max(1, ...sorted.map((n) => n.expressionCount))

  // 根据节点规模计算清爽的理想连线净距，确保悬停时的连线数字胶囊绝不被挤扁
  const count = sorted.length
  const edgeClearGap = count <= 10 ? 116 : count <= 20 ? 92 : 76
  const minCollisionGap = count <= 10 ? 48 : count <= 20 ? 34 : 26

  // 1. 确定性均匀圆周/螺旋初始化（无单点中心锚定，所有节点地位平等参与力学松弛）
  const nodes: PositionedUserGraphNode[] = sorted.map((node, rank) => {
    let prominence = 0
    let r = 16
    let tier: UserGraphNodeTier = 'outer'

    if (maxCitations > 0 && node.citationCount > 0) {
      prominence = Math.sqrt(node.citationCount / maxCitations)
      r = Math.round((20 + prominence * 16) * 10) / 10
      tier = rank === 0 || (rank < 3 && prominence >= 0.75) ? 'lead' : 'mid'
    } else if (maxCitations === 0) {
      prominence = Math.sqrt(Math.max(0, node.expressionCount) / maxExpressions) * 0.5
      r = Math.round((17 + prominence * 9) * 10) / 10
      tier = rank === 0 ? 'mid' : 'outer'
    }

    if (count === 1) {
      return { ...node, rank, x: USER_GRAPH_VIEW.centerX, y: USER_GRAPH_VIEW.centerY, r, prominence, tier }
    }

    const angle = (rank / count) * Math.PI * 2 + (rank % 2) * 0.28 - Math.PI / 6
    const ringRadius = 110 + Math.sqrt(rank + 1) * 42
    const x = USER_GRAPH_VIEW.centerX + Math.cos(angle) * ringRadius * 1.25
    const y = USER_GRAPH_VIEW.centerY + Math.sin(angle) * ringRadius * 0.85
    return { ...node, rank, x, y, r, prominence, tier }
  })

  const indexById = new Map(nodes.map((node, idx) => [node.uuid, idx]))
  const validEdges = rawEdges.filter((e) => indexById.has(e.fromUserUuid) && indexById.has(e.toUserUuid) && e.fromUserUuid !== e.toUserUuid)

  // 2. 标准 Fruchterman-Reingold 风格力导向松弛（全局排斥 + 连线弹簧 + 碰撞保护 + 轻微防漂移引力）
  const fx = new Float64Array(count)
  const fy = new Float64Array(count)
  const repulsionK = count <= 10 ? 22000 : count <= 20 ? 17000 : 13000

  for (let step = 0; step < 180; step++) {
    fx.fill(0)
    fy.fill(0)
    const cooling = 1 - step / 220

    // 全局电荷排斥：所有节点均匀舒展成网
    for (let i = 0; i < count; i++) {
      for (let j = i + 1; j < count; j++) {
        const a = nodes[i]
        const b = nodes[j]
        let dx = b.x - a.x
        let dy = b.y - a.y
        let dist = Math.hypot(dx, dy)
        if (dist < 0.01) {
          const fallback = (i + j + 1) * GOLDEN_ANGLE
          dx = Math.cos(fallback)
          dy = Math.sin(fallback)
          dist = 1
        }
        const ux = dx / dist
        const uy = dy / dist
        const rep = Math.min(28, repulsionK / (dist * dist + 140))
        fx[i] -= ux * rep
        fy[i] -= uy * rep
        fx[j] += ux * rep
        fy[j] += uy * rep

        // 硬碰撞排斥，确保节点间留有清晰空隙
        const minDist = a.r + b.r + minCollisionGap
        if (dist < minDist) {
          const push = (minDist - dist) * 0.45
          fx[i] -= ux * push
          fy[i] -= uy * push
          fx[j] += ux * push
          fy[j] += uy * push
        }
      }
    }

    // 弹簧引力/斥力：互引边收敛到理想长度，既让相关作者聚团，又保证足够边长显示互引数字
    for (const edge of validEdges) {
      const ia = indexById.get(edge.fromUserUuid)!
      const ib = indexById.get(edge.toUserUuid)!
      const a = nodes[ia]
      const b = nodes[ib]
      const dx = b.x - a.x
      const dy = b.y - a.y
      const dist = Math.hypot(dx, dy) || 1
      const ux = dx / dist
      const uy = dy / dist
      const ideal = a.r + b.r + edgeClearGap
      const strength = 0.045 * (1 + Math.log1p(edge.interactionCount) * 0.2)
      const spring = Math.max(-18, Math.min(18, (dist - ideal) * strength))
      fx[ia] += ux * spring
      fy[ia] += uy * spring
      fx[ib] -= ux * spring
      fy[ib] -= uy * spring
    }

    // 极轻的宽屏框内聚力，防止孤立分量无限漂远（不偏向任何单一节点）
    for (let i = 0; i < count; i++) {
      fx[i] += (USER_GRAPH_VIEW.centerX - nodes[i].x) * 0.008
      fy[i] += (USER_GRAPH_VIEW.centerY - nodes[i].y) * 0.013
    }

    const maxMove = 16 * cooling + 1.5
    for (let i = 0; i < count; i++) {
      const mag = Math.hypot(fx[i], fy[i])
      if (mag > 0) {
        const clamped = Math.min(mag, maxMove)
        nodes[i].x += (fx[i] / mag) * clamped
        nodes[i].y += (fy[i] / mag) * clamped
      }
    }
  }

  // 3. 整体居中并等比适配画布可视区（只缩不放，不扭曲网络拓扑比例）
  let minX = Infinity
  let maxX = -Infinity
  let minY = Infinity
  let maxY = -Infinity
  for (const node of nodes) {
    minX = Math.min(minX, node.x - node.r)
    maxX = Math.max(maxX, node.x + node.r)
    minY = Math.min(minY, node.y - node.r)
    maxY = Math.max(maxY, node.y + node.r)
  }
  const spanX = Math.max(1, maxX - minX)
  const spanY = Math.max(1, maxY - minY)
  const availW = USER_GRAPH_VIEW.width - PAD_X * 2
  const availH = USER_GRAPH_VIEW.height - PAD_Y * 2
  const fitScale = Math.min(1, availW / spanX, availH / spanY)
  const midBoxX = (minX + maxX) / 2
  const midBoxY = (minY + maxY) / 2

  for (const node of nodes) {
    node.x = USER_GRAPH_VIEW.centerX + (node.x - midBoxX) * fitScale
    node.y = USER_GRAPH_VIEW.centerY + (node.y - midBoxY) * fitScale
    node.x = Math.max(node.r + 24, Math.min(USER_GRAPH_VIEW.width - node.r - 24, node.x))
    node.y = Math.max(node.r + 24, Math.min(USER_GRAPH_VIEW.height - node.r - 24, node.y))
    node.x = Math.round(node.x * 10) / 10
    node.y = Math.round(node.y * 10) / 10
  }

  // 4. 构造外缘裁剪的二次贝塞尔连线及真实中点坐标
  const maxEdgeWeight = Math.max(1, ...validEdges.map((e) => e.interactionCount))
  const edges: PositionedUserGraphEdge[] = validEdges.map((edge, idx) => {
    const a = nodes[indexById.get(edge.fromUserUuid)!]
    const b = nodes[indexById.get(edge.toUserUuid)!]
    const dx = b.x - a.x
    const dy = b.y - a.y
    const dist = Math.hypot(dx, dy) || 1
    const ux = dx / dist
    const uy = dy / dist
    const startPad = Math.min(a.r + 4, dist * 0.42)
    const endPad = Math.min(b.r + 4, dist * 0.42)
    const x1 = Math.round((a.x + ux * startPad) * 10) / 10
    const y1 = Math.round((a.y + uy * startPad) * 10) / 10
    const x2 = Math.round((b.x - ux * endPad) * 10) / 10
    const y2 = Math.round((b.y - uy * endPad) * 10) / 10
    const visibleLength = Math.round(Math.hypot(x2 - x1, y2 - y1) * 10) / 10
    const mx = (x1 + x2) / 2
    const my = (y1 + y2) / 2
    const bend = Math.min(22, visibleLength * 0.1) * (idx % 2 === 0 ? 1 : -1)
    const cx = Math.round((mx + -uy * bend) * 10) / 10
    const cy = Math.round((my + ux * bend) * 10) / 10
    const midX = Math.round((0.25 * x1 + 0.5 * cx + 0.25 * x2) * 10) / 10
    const midY = Math.round((0.25 * y1 + 0.5 * cy + 0.25 * y2) * 10) / 10
    const weightRatio = Math.sqrt(edge.interactionCount / maxEdgeWeight)
    return {
      ...edge,
      x1,
      y1,
      x2,
      y2,
      cx,
      cy,
      midX,
      midY,
      visibleLength,
      strokeWidth: Math.round((1.15 + weightRatio * 1.85) * 10) / 10,
      opacity: Math.round((0.22 + weightRatio * 0.26) * 100) / 100,
    }
  })

  return { nodes, edges }
}
