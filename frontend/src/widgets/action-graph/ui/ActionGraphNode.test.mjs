import { describe, expect, test } from 'bun:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { computeCitationTier, createActionLayout, GRAPH_WIDTH } from '../lib/layout.ts'
import { createGraphStyles } from './graphStyles.ts'
import { ActionGraphNodeButton } from './ActionGraph.tsx'
import { GraphTooltipCard } from './GraphTooltip.tsx'

const palette = {
  surface: '#ffffff',
  soft: '#f5f4f0',
  line: '#e4e2dc',
  ink: '#1a1a18',
  muted: '#6e6d68',
  signal: '#1d4ed8',
  signalSoft: '#eaf2ef',
  blue: '#4d7894',
  purple: '#7c5fa8',
  coral: '#c25747',
}

const baseNode = {
  uuid: 'node-1',
  graphUuid: 'graph-1',
  number: 1,
  code: '1',
  authorUuid: 'user-1',
  title: '先炒蛋再下番茄更稳',
  expressionTitle: '先炒蛋再下番茄更稳',
  expressionMarkdown: '蛋先盛出再炒番茄出汁，成品不容易散。',
  markdown: '蛋先盛出再炒番茄出汁，成品不容易散。',
  images: [],
  conversation: [],
  createdAt: '2026-12-07T12:00:00+08:00',
}

describe('ActionGraph node avatar, layout, tooltip and styles', () => {
  test('createGraphStyles uses unified dashed citation edges and highlights hub, source, downstream, list hover and active states', () => {
    const styles = createGraphStyles(palette)
    const bySelector = new Map(styles.map((rule) => [rule.selector, rule.style]))

    const baseRule = bySelector.get('node')
    expect(baseRule).not.toHaveProperty('label')
    expect(baseRule).toHaveProperty('width', 34)
    expect(baseRule).toHaveProperty('height', 34)

    expect(bySelector.get('node.tier-1')).toMatchObject({ width: 40, height: 40, 'border-width': 2 })
    expect(bySelector.get('node.tier-2')).toMatchObject({
      width: 50,
      height: 50,
      'border-color': palette.signal,
      'border-width': 2.5,
      'underlay-color': palette.signal,
    })
    expect(bySelector.get('edge')).toMatchObject({
      'line-style': 'dashed',
      'line-dash-pattern': [5, 4],
      'arrow-scale': 1.25,
      'target-distance-from-node': 2,
    })
    expect(bySelector.has('edge.same-author')).toBe(false)
    expect(bySelector.has('edge.other-author')).toBe(false)

    expect(bySelector.get('node.main')).toHaveProperty('border-color', palette.blue)
    expect(bySelector.get('edge.main')).toHaveProperty('line-color', palette.blue)
    expect(bySelector.get('node.outside')).toHaveProperty('opacity', 0.36)
    expect(bySelector.get('edge.outside')).toHaveProperty('opacity', 0.22)
    expect(bySelector.get('node.source')).toMatchObject({ 'border-color': palette.blue, opacity: 1 })
    expect(bySelector.get('node.downstream')).toMatchObject({ 'border-color': palette.signal, opacity: 1 })
    expect(bySelector.get('node.list-hovered')).toMatchObject({ 'border-color': palette.signal, opacity: 1 })

    expect(bySelector.get('edge.related')).toMatchObject({ width: 2.6, 'line-color': palette.signal, 'arrow-scale': 1.3, opacity: 1 })
    expect(bySelector.has('edge.active')).toBe(false)
    expect(bySelector.get('node.active')).toMatchObject({
      'border-width': 3.5,
      'border-color': palette.signal,
      'underlay-opacity': 0.22,
      'underlay-padding': 7,
      opacity: 1,
    })
  })

  test('computeCitationTier scales tiers relative to the graph maximum without showing numeric noise', () => {
    expect(computeCitationTier(0, 0)).toBe(0)
    expect(computeCitationTier(0, 5)).toBe(0)
    expect(computeCitationTier(1, 1)).toBe(1)
    // 小图最高 2 次时，2 次即为高引用核心档
    expect(computeCitationTier(2, 2)).toBe(2)
    expect(computeCitationTier(1, 2)).toBe(1)
    // 大图最高 10 次时，60% 以上为高引用核心档，其余有引用归入中档
    expect(computeCitationTier(6, 10)).toBe(2)
    expect(computeCitationTier(5, 10)).toBe(1)
    expect(computeCitationTier(1, 10)).toBe(1)
  })

  test('createActionLayout expands canvas width for wide sibling branches and assigns relative citation tiers', () => {
    const hub = { ...baseNode, uuid: 'n-hub', number: 1, code: '1' }
    const mid = {
      ...baseNode,
      uuid: 'n-mid',
      number: 2,
      code: '2',
      mergedParentUuids: ['n-hub'],
      citations: [{
        sourceUuid: 'n-hub',
        sourceVersion: 1,
        stance: 'adopt',
        opinion: '补充论据',
        snapshot: '摘要',
        createdAt: '2026-12-08T12:00:00+08:00',
      }],
    }
    const branches = Array.from({ length: 5 }, (_, idx) => ({
      ...baseNode,
      uuid: `n-${idx + 3}`,
      number: idx + 3,
      code: String(idx + 3),
      mergedParentUuids: idx === 0 ? ['n-hub', 'n-mid'] : ['n-hub'],
      citations: [
        {
          sourceUuid: 'n-hub',
          sourceVersion: 1,
          stance: 'adopt',
          opinion: `支持点 ${idx + 1}`,
          snapshot: '摘要',
          createdAt: '2026-12-09T12:00:00+08:00',
        },
        ...(idx === 0 ? [{
          sourceUuid: 'n-mid',
          sourceVersion: 1,
          stance: 'doubt',
          opinion: '对中档节点提出补充',
          snapshot: '摘要',
          createdAt: '2026-12-09T12:00:00+08:00',
        }] : []),
      ],
    }))

    const layout = createActionLayout([hub, mid, ...branches], [])
    expect(layout.width).toBeGreaterThan(GRAPH_WIDTH)
    expect(layout.citedByCounts.get('n-hub')).toBe(6)
    expect(layout.citedByCounts.get('n-mid')).toBe(1)
    expect(layout.citationTiers.get('n-hub')).toBe(2)
    expect(layout.citationTiers.get('n-mid')).toBe(1)
    expect(layout.citationTiers.get('n-4')).toBe(0)
  })

  test('renders author avatar scaled by citationTier with list-hover and pinned-chain states', () => {
    const html = renderToStaticMarkup(createElement(ActionGraphNodeButton, {
      node: baseNode,
      author: { uuid: 'user-1', name: '乔', avatar: 'https://example.com/a.png', backgroundImage: '', bio: '', gender: 'unknown' },
      authorName: '乔',
      citationTier: 2,
      isHighlightTip: true,
      isListHovered: true,
      selected: true,
      locatePulseSeq: 1,
      outside: false,
      left: 100,
      top: 120,
      onSelect() {},
      onShowHover() {},
      onHideHover() {},
    }))

    expect(html).toContain('<img ')
    expect(html).toContain('src="https://example.com/a.png"')
    expect(html).toContain('data-citation-tier="2"')
    expect(html).toContain('data-list-hovered="true"')
    expect(html).toContain('data-highlight-tip="true"')
    expect(html).toContain('data-highlight-tip-badge="node-1"')
    expect(html).toContain('data-selected="true"')
    expect(html).toContain('data-locate-pulse="node-1"')
    expect(html).not.toContain('data-expression-badge=')
    expect(html).not.toContain('title="')
  })

  test('falls back to author initial and marks outside opacity state', () => {
    const html = renderToStaticMarkup(createElement(ActionGraphNodeButton, {
      node: baseNode,
      author: { uuid: 'user-1', name: '林深', avatar: '', backgroundImage: '', bio: '', gender: 'unknown' },
      authorName: '林深',
      outside: true,
      left: 80,
      top: 90,
      onSelect() {},
      onShowHover() {},
      onHideHover() {},
    }))

    expect(html).not.toContain('<img ')
    expect(html).toContain('>林<')
    expect(html).toContain('data-outside="true"')
    expect(html).toContain('data-citation-tier="0"')
  })

  test('GraphTooltipCard renders expression title and citation count for nodes, and stance + opinion + titles for edges', () => {
    const users = new Map([
      ['user-1', { uuid: 'user-1', name: '乔', avatar: '', backgroundImage: '', bio: '', gender: 'unknown' }],
      ['user-2', { uuid: 'user-2', name: '林深', avatar: '', backgroundImage: '', bio: '', gender: 'unknown' }],
    ])

    const nodeHtml = renderToStaticMarkup(createElement(GraphTooltipCard, {
      node: { ...baseNode, problem: { uuid: 'p-1', title: '如何控制番茄出汁火候' } },
      users,
      citedByCount: 3,
    }))
    expect(nodeHtml).toContain('先炒蛋再下番茄更稳')
    expect(nodeHtml).toContain('被引用 3 次')
    expect(nodeHtml).toContain('如何控制番茄出汁火候')
    expect(nodeHtml).not.toContain('行动 1')

    const targetNode = {
      ...baseNode,
      uuid: 'node-2',
      authorUuid: 'user-2',
      title: '中小火慢炒番茄更易出沙',
      expressionTitle: '中小火慢炒番茄更易出沙',
    }
    const edgeHtml = renderToStaticMarkup(createElement(GraphTooltipCard, {
      reference: {
        uuid: 'node-1:node-2',
        source: baseNode,
        target: targetNode,
        sameAuthor: false,
        incorporated: true,
        isCitation: true,
        stance: 'doubt',
        opinion: '火候偏大时蛋香更浓，但番茄容易糊底，建议拆开控温。',
        snapshot: '',
        createdAt: '2026-12-08T14:30:00+08:00',
      },
      users,
    }))
    expect(edgeHtml).toContain('质疑这条观点')
    expect(edgeHtml).toContain('引用理由')
    expect(edgeHtml).toContain('火候偏大时蛋香更浓，但番茄容易糊底，建议拆开控温。')
    expect(edgeHtml).toContain('<time')
    expect(edgeHtml).not.toContain('line-clamp-4')
    expect(edgeHtml).toContain('引用方 · 林深：')
    expect(edgeHtml).toContain('中小火慢炒番茄更易出沙')
    expect(edgeHtml).toContain('被引用 · 乔：')
    expect(edgeHtml).toContain('先炒蛋再下番茄更稳')
  })
})
