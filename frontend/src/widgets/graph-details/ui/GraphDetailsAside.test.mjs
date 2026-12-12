import { describe, expect, test } from 'bun:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { TooltipProvider } from '../../../shared/ui/tooltip/Tooltip.tsx'
import { GraphDetailsAside } from './GraphDetailsAside.tsx'

const baseGraph = {
  uuid: 'graph-1',
  ownerUuid: 'user-1',
  participantUuids: [],
  participantCount: 3,
  expressionCount: 8,
  actionCount: 11,
  title: '一锅番茄面的复盘',
  description: '',
  descriptionMarkdown: true,
  avatar: '',
  backgroundImage: '',
  createdAt: '2026-10-18T12:00:00+08:00',
  updatedAt: '2026-10-18T12:00:00+08:00',
}

const render = (description, descriptionMarkdown = true, overrides = {}, users = []) => renderToStaticMarkup(
  createElement(
    TooltipProvider,
    null,
    createElement(GraphDetailsAside, {
      graph: { ...baseGraph, description, descriptionMarkdown, ...overrides },
      users,
    }),
  ),
)

describe('graph details card', () => {
  test('renders unified graph card with Markdown description and inert links', () => {
    const html = render('**一起练习**\n\n- 第一条\n\n[链接](https://example.com)')
    expect(html).toContain('一锅番茄面的复盘')
    expect(html).toContain('<strong>一起练习</strong>')
    expect(html).toContain('<li>第一条</li>')
    expect(html).toContain('链接')
    expect(html).not.toContain('<a ')
    expect(html).not.toContain('**一起练习**')
    expect(html).not.toContain('>详情')
  })

  test('renders plain text when markdown is disabled', () => {
    const html = render('**一起练习**\n\n- 第一条', false)
    expect(html).toContain('一起练习')
    expect(html).not.toContain('**一起练习**')
    expect(html).not.toContain('<strong>一起练习</strong>')
    expect(html).not.toContain('<li>第一条</li>')
  })

  test('orders title, stats, description, participants and lightweight creation date consistently', () => {
    const html = render(
      '一起记录每周实验结果。',
      false,
      { participantUuids: ['user-1'] },
      [{
        uuid: 'user-1',
        name: '乔',
        avatar: '',
        backgroundImage: '',
        bio: '',
        gender: 'unknown',
      }],
    )

    const titlePos = html.indexOf('一锅番茄面的复盘')
    const statsPos = html.indexOf('data-tooltip="3 人参与"')
    const descriptionPos = html.indexOf('一起记录每周实验结果。')
    const participantsPos = html.indexOf('参与者')
    const createdAtPos = html.indexOf('创建于')

    expect(titlePos).toBeGreaterThan(-1)
    expect(statsPos).toBeGreaterThan(titlePos)
    expect(descriptionPos).toBeGreaterThan(statsPos)
    expect(participantsPos).toBeGreaterThan(descriptionPos)
    expect(createdAtPos).toBeGreaterThan(participantsPos)
    expect(html).toContain('<time')
  })
})
