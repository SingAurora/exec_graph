import { describe, expect, test } from 'bun:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { layoutDiscoveryUserGraph, USER_GRAPH_VIEW } from '../lib/user-graph-layout.ts'
import { DiscoveryUserGraphCanvas } from './DiscoveryUserGraphCanvas.tsx'
import { DiscoveryUserGraphHoverCard } from './DiscoveryUserGraphHoverCard.tsx'

describe('DiscoveryUserGraph modular components', () => {
  const sampleNodes = [
    {
      uuid: 'u1',
      name: '乔',
      avatar: 'https://example.com/a1.png',
      bio: '**专注**番茄面复盘与 [引序](https://example.com)',
      citationCount: 8,
      expressionCount: 5,
      topExpressionTitle: '为什么汤底要先炒出红油',
    },
    {
      uuid: 'u2',
      name: '林远',
      avatar: '',
      bio: '长期关注火候实验',
      citationCount: 3,
      expressionCount: 4,
      topExpressionTitle: '中火慢熬对比实验',
    },
  ]

  const sampleEdges = [
    { fromUserUuid: 'u1', toUserUuid: 'u2', interactionCount: 4 },
  ]

  test('canvas renders pure-avatar nodes without native <title> tooltips and shows midpoint pills only when space allows', () => {
    const layout = layoutDiscoveryUserGraph(sampleNodes, sampleEdges)
    const html = renderToStaticMarkup(
      createElement(DiscoveryUserGraphCanvas, {
        layout,
        pan: { x: 0, y: 0 },
        zoom: 1,
        hoveredId: 'u1',
        hoveredNeighbors: new Set(['u2']),
        failedAvatars: {},
        onHoverChange() {},
        onSelectNode() {},
        onAvatarError() {},
      }),
    )

    expect(html).toContain('data-discovery-user-graph-svg')
    expect(html).toContain('data-user-graph-node="u1"')
    expect(html).toContain('data-user-graph-node="u2"')
    // 纯头像设计：不含原生 <title> 浮窗
    expect(html).not.toContain('<title>')
    // 悬停且边长充裕时显示互引次数微标
    expect(html).toContain('data-user-graph-edge-badges')
    expect(html).toContain('4 次')
  })

  test('hover card switches side away from hovered node and strips markdown syntax from bio', () => {
    const leftNode = {
      ...sampleNodes[0],
      x: USER_GRAPH_VIEW.centerX - 180,
      y: USER_GRAPH_VIEW.centerY,
      r: 32,
      tier: 'lead',
    }
    const rightNode = {
      ...sampleNodes[1],
      x: USER_GRAPH_VIEW.centerX + 180,
      y: USER_GRAPH_VIEW.centerY,
      r: 22,
      tier: 'mid',
    }

    const htmlForLeftNode = renderToStaticMarkup(
      createElement(DiscoveryUserGraphHoverCard, {
        hoveredNode: leftNode,
        connections: [{ uuid: 'u2', name: '林远', count: 4 }],
      }),
    )
    expect(htmlForLeftNode).toContain('data-card-side="right"')
    expect(htmlForLeftNode).toContain('专注番茄面复盘与 引序')
    expect(htmlForLeftNode).not.toContain('**专注**')
    expect(htmlForLeftNode).toContain('为什么汤底要先炒出红油')
    expect(htmlForLeftNode).toContain('林远')

    const htmlForRightNode = renderToStaticMarkup(
      createElement(DiscoveryUserGraphHoverCard, {
        hoveredNode: rightNode,
        connections: [],
      }),
    )
    expect(htmlForRightNode).toContain('data-card-side="left"')
  })
})
