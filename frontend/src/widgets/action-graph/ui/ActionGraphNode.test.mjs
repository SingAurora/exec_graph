import { describe, expect, test } from 'bun:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createGraphStyles } from './graphStyles.ts'
import { ActionGraphNodeButton } from './ActionGraph.tsx'

const palette = {
  surface: '#ffffff',
  soft: '#f5f4f0',
  line: '#e4e2dc',
  ink: '#1a1a18',
  muted: '#6e6d68',
  signal: '#236b59',
  signalSoft: '#eaf2ef',
  blue: '#4d7894',
  purple: '#7c5fa8',
  coral: '#c25747',
}

const baseNode = {
  uuid: 'node-1',
  graphUuid: 'graph-1',
  number: 1,
  code: 'A1B2',
  authorUuid: 'user-1',
  title: '煮一锅番茄面',
  markdown: '煮一锅番茄面。',
  images: [],
  conversation: [],
  createdAt: '2026-12-07T12:00:00+08:00',
}

describe('ActionGraph node avatar and styles', () => {
  test('createGraphStyles separates pinned chain context (blue + dim outside) from active cursor and related edges (signal)', () => {
    const styles = createGraphStyles(palette)
    const bySelector = new Map(styles.map((rule) => [rule.selector, rule.style]))

    const baseRule = bySelector.get('node')
    expect(baseRule).not.toHaveProperty('label')
    expect(baseRule).toHaveProperty('width', 38)
    expect(baseRule).toHaveProperty('height', 38)
    expect(baseRule).toHaveProperty('border-width', 1.5)

    expect(bySelector.get('node.main')).toHaveProperty('border-color', palette.blue)
    expect(bySelector.get('edge.main')).toHaveProperty('line-color', palette.blue)
    expect(bySelector.get('node.outside')).toHaveProperty('opacity', 0.36)
    expect(bySelector.get('edge.outside')).toHaveProperty('opacity', 0.22)

    expect(bySelector.get('edge.related')).toMatchObject({ width: 2.6, 'line-color': palette.signal, opacity: 1 })
    expect(bySelector.get('edge.active')).toMatchObject({ width: 4, 'line-color': palette.signal, opacity: 1 })
    expect(bySelector.get('node.active')).toMatchObject({
      'border-width': 3.5,
      'border-color': palette.signal,
      'underlay-opacity': 0.22,
      'underlay-padding': 7,
      opacity: 1,
    })
  })

  test('renders author avatar image, expression bubble, pinned chain badge, and selection/locate states', () => {
    const html = renderToStaticMarkup(createElement(ActionGraphNodeButton, {
      node: baseNode,
      author: { uuid: 'user-1', name: '乔', avatar: 'https://example.com/a.png', backgroundImage: '', bio: '', gender: 'unknown' },
      authorName: '乔',
      level: 2,
      hasExpression: true,
      isHighlightTip: true,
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
    expect(html).toContain('rounded-full')
    expect(html).toContain('data-expression-badge="node-1"')
    expect(html).toContain('data-highlight-tip="true"')
    expect(html).toContain('data-highlight-tip-badge="node-1"')
    expect(html).toContain('fill="var(--surface)"')
    expect(html).not.toContain('fill="var(--signal)"')
    expect(html).toContain('data-selected="true"')
    expect(html).toContain('data-locate-pulse="node-1"')
    expect(html).toContain('title="乔 · 节点 A1B2，深度 2，含表达，已钉住链路"')
  })

  test('falls back to author initial without expression badge and marks outside opacity state', () => {
    const html = renderToStaticMarkup(createElement(ActionGraphNodeButton, {
      node: baseNode,
      author: { uuid: 'user-1', name: '林深', avatar: '', backgroundImage: '', bio: '', gender: 'unknown' },
      authorName: '林深',
      level: 1,
      hasExpression: false,
      outside: true,
      left: 80,
      top: 90,
      onSelect() {},
      onShowHover() {},
      onHideHover() {},
    }))

    expect(html).not.toContain('<img ')
    expect(html).toContain('>林<')
    expect(html).not.toContain('data-expression-badge=')
    expect(html).toContain('data-outside="true"')
    expect(html).toContain('title="林深 · 节点 A1B2，深度 1"')
  })
})
