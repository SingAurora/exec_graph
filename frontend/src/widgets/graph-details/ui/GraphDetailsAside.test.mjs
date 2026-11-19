import { describe, expect, test } from 'bun:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { GraphDetailsAside } from './GraphDetailsAside.tsx'

const render = (description) => renderToStaticMarkup(createElement(GraphDetailsAside, {
  description,
  createdAt: '2026-10-18T12:00:00+08:00',
  actionCount: 3,
  participantUuids: [],
  users: [],
}))

describe('graph details card', () => {
  test('renders the graph description as Markdown with inert links', () => {
    const html = render('**一起练习**\n\n- 第一条\n\n[链接](https://example.com)')
    expect(html).toContain('图简介')
    expect(html).toContain('<strong>一起练习</strong>')
    expect(html).toContain('<li>第一条</li>')
    expect(html).toContain('链接')
    expect(html).not.toContain('<a ')
    expect(html).not.toContain('**一起练习**')
  })

  test('omits the description section when empty', () => {
    expect(render('')).not.toContain('图简介')
  })
})
