import { describe, expect, it } from 'bun:test'
import { layoutDiscoveryUserGraph, USER_GRAPH_VIEW } from './user-graph-layout.ts'

describe('layoutDiscoveryUserGraph', () => {
  it('空数据时返回空节点与空边', () => {
    expect(layoutDiscoveryUserGraph([], [])).toEqual({ nodes: [], edges: [] })
  })

  it('去中心化力导向布局保持克制半径梯度、节点零重叠且连线留有足够边长空间', () => {
    const rawNodes = [
      { uuid: 'u-low', name: '丙', avatar: '', citationCount: 1, expressionCount: 2 },
      { uuid: 'u-top', name: '甲', avatar: '', citationCount: 25, expressionCount: 10 },
      { uuid: 'u-mid', name: '乙', avatar: '', citationCount: 9, expressionCount: 6 },
      { uuid: 'u-zero', name: '丁', avatar: '', citationCount: 0, expressionCount: 3 },
    ]
    const rawEdges = [
      { fromUserUuid: 'u-top', toUserUuid: 'u-mid', interactionCount: 6 },
      { fromUserUuid: 'u-mid', toUserUuid: 'u-low', interactionCount: 3 },
      { fromUserUuid: 'u-top', toUserUuid: 'u-low', interactionCount: 1 },
    ]

    const { nodes, edges } = layoutDiscoveryUserGraph(rawNodes, rawEdges)
    expect(nodes.map((n) => n.uuid)).toEqual(['u-top', 'u-mid', 'u-low', 'u-zero'])
    expect(nodes[0].tier).toBe('lead')
    expect(nodes[0].r).toBeLessThanOrEqual(36)
    expect(nodes[0].r).toBeGreaterThan(nodes[1].r)
    expect(nodes[1].r).toBeGreaterThan(nodes[2].r)
    expect(nodes[2].r).toBeGreaterThan(nodes[3].r)
    expect(nodes[3].tier).toBe('outer')

    // 任意两节点头像圆心距大于半径之和，且都在画布可视区域内
    for (let i = 0; i < nodes.length; i++) {
      const a = nodes[i]
      expect(a.x).toBeGreaterThanOrEqual(a.r)
      expect(a.x).toBeLessThanOrEqual(USER_GRAPH_VIEW.width - a.r)
      expect(a.y).toBeGreaterThanOrEqual(a.r)
      expect(a.y).toBeLessThanOrEqual(USER_GRAPH_VIEW.height - a.r)
      for (let j = i + 1; j < nodes.length; j++) {
        const b = nodes[j]
        expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(a.r + b.r + 12)
      }
    }

    // 相连节点之间留有足够边长空间，避免互引数字胶囊被挤压
    expect(edges).toHaveLength(3)
    for (const edge of edges) {
      expect(edge.visibleLength).toBeGreaterThan(54)
    }
    expect(edges[0].strokeWidth).toBeGreaterThan(edges[2].strokeWidth)
  })
})
