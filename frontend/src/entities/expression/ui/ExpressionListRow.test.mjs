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

  test('renders up to three deduplicated thumbnails from markdown and html-widget blocks with +N badge', () => {
    const img1 = '/api/commands/media/file?assetUuid=11111111-1111-4111-8111-111111111111'
    const img2 = '/api/commands/media/file?assetUuid=22222222-2222-4222-8222-222222222222'
    const img3 = '/api/commands/media/file?assetUuid=33333333-3333-4333-8333-333333333333'
    const img4 = '/api/commands/media/file?assetUuid=44444444-4444-4444-8444-444444444444'
    const html = renderRow({
      markdown: [
        '对比说明',
        '',
        '```html-widget',
        `<img src="${img1}" /><img src="${img2}" /><script>const a = "${img1}"; const b = "${img3}"</script>`,
        '```',
        '',
        `![实拍四](${img4})`,
      ].join('\n'),
    })

    expect(html).toContain(`${img1}&amp;variant=preview`)
    expect(html).toContain(`${img2}&amp;variant=preview`)
    expect(html).toContain(`${img3}&amp;variant=preview`)
    expect(html).not.toContain(`${img4}&amp;variant=preview`)
    expect(html).toContain('+1')
  })
})
