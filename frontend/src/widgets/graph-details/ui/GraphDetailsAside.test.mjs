import { describe, expect, test } from 'bun:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { GraphDetailsAside } from './GraphDetailsAside.tsx'

const render = (description, descriptionMarkdown = true) => renderToStaticMarkup(createElement(GraphDetailsAside, {
  description,
  descriptionMarkdown,
  createdAt: '2026-10-18T12:00:00+08:00',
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

  test('renders plain text when markdown is disabled', () => {
    const html = render('**一起练习**\n\n- 第一条', false)
    expect(html).toContain('一起练习')
    expect(html).not.toContain('**一起练习**')
    expect(html).not.toContain('<strong>一起练习</strong>')
    expect(html).not.toContain('<li>第一条</li>')
  })

  test('omits the description section when empty', () => {
    expect(render('')).not.toContain('图简介')
  })

  test('orders description before participants and lightweight creation date without duplicate header stats', () => {
    const html = renderToStaticMarkup(createElement(GraphDetailsAside, {
      description: '一起记录每周实验结果。',
      descriptionMarkdown: false,
      createdAt: '2026-10-18T12:00:00+08:00',
      participantUuids: ['user-1'],
      users: [{
        uuid: 'user-1',
        name: '乔',
        avatar: '',
        backgroundImage: '',
        bio: '',
        gender: 'unknown',
      }],
    }))

    const descriptionPos = html.indexOf('图简介')
    const participantsPos = html.indexOf('参与者')
    const createdAtPos = html.indexOf('创建于')

    expect(descriptionPos).toBeGreaterThan(-1)
    expect(participantsPos).toBeGreaterThan(descriptionPos)
    expect(createdAtPos).toBeGreaterThan(participantsPos)
    expect(html).toContain('<time')
    expect(html).not.toContain('累计行动')
    expect(html).not.toContain('最近活跃')
  })
})
