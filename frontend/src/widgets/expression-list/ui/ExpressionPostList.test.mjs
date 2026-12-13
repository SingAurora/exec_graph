import { describe, expect, test } from 'bun:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { ExpressionPostList } from './ExpressionPostList.tsx'

const baseUser = {
  uuid: 'user-1',
  name: '乔',
  avatar: '',
  backgroundImage: '',
  bio: '',
  gender: 'unknown',
}

const makeNode = (overrides = {}) => ({
  uuid: 'node-1',
  graphUuid: 'graph-1',
  number: 1,
  authorUuid: 'user-1',
  expressionTitle: '如何熬浓番茄汤底',
  expressionMarkdown: '小火慢炒出红油后加热水。',
  markdown: '记录一次煮番茄面过程。',
  images: [],
  conversation: [],
  createdAt: '2026-12-09T08:00:00+08:00',
  ...overrides,
})

describe('ExpressionPostList problem tag', () => {
  test('renders graph context link above hover-colored # problem tag in expression mode without nesting in button', () => {
    const node = makeNode({
      problem: { uuid: 'prob-1', title: '如何把番茄面的汤底熬浓又不糊锅' },
    })
    const html = renderToStaticMarkup(createElement(ExpressionPostList, {
      nodes: [node],
      actions: [node],
      users: [baseUser],
      mode: 'expression',
      onExplore() {},
      renderContext: () => createElement('a', { href: '#graph?graphUuid=graph-1' }, '一锅番茄面的复盘与引用'),
    }))

    const href = `#graph?${new globalThis.URLSearchParams({ graphUuid: 'graph-1', problemUuid: 'prob-1' }).toString()}`.replaceAll('&', '&amp;')
    expect(html).toContain(href)
    expect(html).toContain('如何把番茄面的汤底熬浓又不糊锅')
    expect(html).not.toContain('aria-')

    const graphIndex = html.indexOf('一锅番茄面的复盘与引用')
    const tagIndex = html.indexOf('如何把番茄面的汤底熬浓又不糊锅')
    expect(graphIndex).toBeGreaterThan(-1)
    expect(tagIndex).toBeGreaterThan(graphIndex)

    const problemLink = html.match(/<a[^>]*problemUuid=prob-1[^>]*>/)?.[0] ?? ''
    expect(problemLink).toContain('text-muted')
    expect(problemLink).toContain('hover:text-signal')
    expect(problemLink).not.toMatch(/(?<![:-])text-signal\b/)

    const buttonSection = html.match(/<button[\s\S]*?<\/button>/)?.[0] ?? ''
    expect(buttonSection).not.toContain('problemUuid=')
  })

  test('does not render problem tag in objective mode or when problem is absent', () => {
    const node = makeNode({
      problem: { uuid: 'prob-1', title: '如何把番茄面的汤底熬浓又不糊锅' },
    })
    const objectiveHtml = renderToStaticMarkup(createElement(ExpressionPostList, {
      nodes: [node],
      actions: [node],
      users: [baseUser],
      mode: 'objective',
      onExplore() {},
    }))
    expect(objectiveHtml).not.toContain('problemUuid=')
    expect(objectiveHtml).not.toContain('如何把番茄面的汤底熬浓又不糊锅')

    const emptyNode = makeNode()
    const emptyHtml = renderToStaticMarkup(createElement(ExpressionPostList, {
      nodes: [emptyNode],
      actions: [emptyNode],
      users: [baseUser],
      mode: 'expression',
      onExplore() {},
    }))
    expect(emptyHtml).not.toContain('problemUuid=')
  })
})
