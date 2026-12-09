import { describe, expect, test } from 'bun:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { ActionPostList } from './ActionPostList.tsx'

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

describe('ActionPostList problem tags', () => {
  test('renders # problem tags above graph context link in expression mode without nesting in button', () => {
    const node = makeNode({
      problems: [
        { uuid: 'prob-1', title: '如何把番茄面的汤底熬浓又不糊锅' },
        { uuid: 'prob-2', title: '下班后半小时快手煮面的最小步骤' },
      ],
    })
    const html = renderToStaticMarkup(createElement(ActionPostList, {
      nodes: [node],
      actions: [node],
      users: [baseUser],
      mode: 'expression',
      onExplore() {},
      renderContext: () => createElement('a', { href: '#graph?graphUuid=graph-1' }, '一锅番茄面的复盘与引用'),
    }))

    const firstHref = `#problem?${new globalThis.URLSearchParams({ graphUuid: 'graph-1', problemUuid: 'prob-1' }).toString()}`.replaceAll('&', '&amp;')
    const secondHref = `#problem?${new globalThis.URLSearchParams({ graphUuid: 'graph-1', problemUuid: 'prob-2' }).toString()}`.replaceAll('&', '&amp;')
    expect(html).toContain(firstHref)
    expect(html).toContain(secondHref)
    expect(html).toContain('如何把番茄面的汤底熬浓又不糊锅')
    expect(html).toContain('下班后半小时快手煮面的最小步骤')
    expect(html).not.toContain('aria-')

    const firstTagIndex = html.indexOf('如何把番茄面的汤底熬浓又不糊锅')
    const graphIndex = html.indexOf('一锅番茄面的复盘与引用')
    expect(firstTagIndex).toBeGreaterThan(-1)
    expect(graphIndex).toBeGreaterThan(firstTagIndex)

    const buttonSection = html.match(/<button[\s\S]*?<\/button>/)?.[0] ?? ''
    expect(buttonSection).not.toContain('#problem?')
  })

  test('does not render problem tags in objective mode or when problems are empty', () => {
    const node = makeNode({
      problems: [{ uuid: 'prob-1', title: '如何把番茄面的汤底熬浓又不糊锅' }],
    })
    const objectiveHtml = renderToStaticMarkup(createElement(ActionPostList, {
      nodes: [node],
      actions: [node],
      users: [baseUser],
      mode: 'objective',
      onExplore() {},
    }))
    expect(objectiveHtml).not.toContain('#problem?')
    expect(objectiveHtml).not.toContain('如何把番茄面的汤底熬浓又不糊锅')

    const emptyNode = makeNode({ problems: [] })
    const emptyHtml = renderToStaticMarkup(createElement(ActionPostList, {
      nodes: [emptyNode],
      actions: [emptyNode],
      users: [baseUser],
      mode: 'expression',
      onExplore() {},
    }))
    expect(emptyHtml).not.toContain('#problem?')
  })
})
