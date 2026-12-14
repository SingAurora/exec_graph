import { describe, expect, test } from 'bun:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { TooltipProvider } from '../../../shared/ui/tooltip/Tooltip.tsx'
import { ExpressionListRow } from './ExpressionListRow.tsx'

const baseExpression = {
  uuid: 'expr-1',
  graphUuid: 'graph-1',
  graphTitle: '一锅番茄面的复盘与引用',
  authorUuid: 'user-1',
  author: { uuid: 'user-1', name: '乔', avatar: '' },
  title: '如何把番茄面汤底熬浓',
  markdown: '小火慢炒出红油后加热水。',
  citationCount: 2,
  evidenceCount: 3,
  createdAt: '2026-12-10T08:00:00+08:00',
  updatedAt: '2026-12-10T08:00:00+08:00',
  problem: { uuid: 'prob-1', title: '汤底不浓怎么办' },
}

const renderRow = (overrides = {}) => renderToStaticMarkup(
  createElement(
    TooltipProvider,
    null,
    createElement(ExpressionListRow, {
      expression: { ...baseExpression, ...overrides },
      onOpen() {},
      onOpenGraph() {},
    }),
  ),
)

describe('ExpressionListRow graph & problem ordering', () => {
  test('renders graph title above problem title and keeps problem title muted until hover', () => {
    const html = renderRow()
    const graphIndex = html.indexOf('一锅番茄面的复盘与引用')
    const problemIndex = html.indexOf('汤底不浓怎么办')
    expect(graphIndex).toBeGreaterThan(-1)
    expect(problemIndex).toBeGreaterThan(graphIndex)

    const problemLink = html.match(/<a[^>]*problemUuid=prob-1[\s\S]*?<\/a>/)?.[0] ?? ''
    expect(problemLink).toContain('text-muted')
    expect(problemLink).toContain('hover:text-signal')
    expect(problemLink).not.toMatch(/(?<![:-])text-signal\b/)
    expect(problemLink).toContain('<svg')
    expect(problemLink).not.toContain('>#<')
  })

  test('hides citation and evidence metrics while preserving unread dot and trailing action when showMetrics is false', () => {
    const html = renderToStaticMarkup(
      createElement(
        TooltipProvider,
        null,
        createElement(ExpressionListRow, {
          expression: baseExpression,
          showMetrics: false,
          unread: true,
          trailing: createElement('button', { type: 'button' }, '标记已读'),
          onOpen() {},
          onOpenGraph() {},
        }),
      ),
    )

    expect(html).toContain('title="未读通知"')
    expect(html).toContain('标记已读')
    expect(html).toContain('一锅番茄面的复盘与引用')
    expect(html).toContain('汤底不浓怎么办')
    expect(html).not.toContain('次被引用')
    expect(html).not.toContain('条行动依据')
  })

  test('renders private myTags pills when present and uses clickable buttons when onSelectTag is provided', () => {
    const htmlWithSelect = renderToStaticMarkup(
      createElement(
        TooltipProvider,
        null,
        createElement(ExpressionListRow, {
          expression: { ...baseExpression, myTags: ['火候', '复盘'] },
          onOpen() {},
          onSelectTag() {},
        }),
      ),
    )
    expect(htmlWithSelect).toContain('data-expression-my-tags')
    expect(htmlWithSelect).toContain('data-expression-my-tag="火候"')
    expect(htmlWithSelect).toContain('#火候')
    expect(htmlWithSelect).toContain('#复盘')
    expect(htmlWithSelect).toContain('title="按私有标签 #火候 筛选"')

    const htmlReadOnly = renderRow({ myTags: ['火候'] })
    expect(htmlReadOnly).toContain('data-expression-my-tag="火候"')
    expect(htmlReadOnly).not.toContain('title="按私有标签 #火候 筛选"')
  })
})
