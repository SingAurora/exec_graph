import { describe, expect, test } from 'bun:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { TooltipProvider } from '../../../shared/ui/tooltip/Tooltip.tsx'
import { GraphContextLink } from './GraphContextLink.tsx'
import { GraphPreview, GraphPreviewCard } from './GraphPreview.tsx'

const sampleGraph = {
  uuid: 'graph-1',
  ownerUuid: 'user-1',
  participantUuids: ['user-1', 'user-2'],
  participantCount: 6,
  expressionCount: 12,
  actionCount: 19,
  title: '一锅番茄面的复盘与引用',
  description: '聚焦**汤底浓度**与火候控制的真实复盘。',
  descriptionMarkdown: true,
  avatar: '',
  backgroundImage: '',
  createdAt: '2026-12-01T08:00:00+08:00',
  updatedAt: '2026-12-10T08:00:00+08:00',
}

const wrap = (node) => renderToStaticMarkup(createElement(TooltipProvider, null, node))

describe('GraphPreview & GraphPreviewCard', () => {
  test('keeps hover card closed by default on GraphContextLink trigger', () => {
    const html = wrap(createElement(GraphContextLink, {
      id: sampleGraph.uuid,
      title: sampleGraph.title,
      onOpen() {},
    }))

    expect(html).toContain('一锅番茄面的复盘与引用')
    expect(html).toContain('data-state="closed"')
    expect(html).not.toContain('聚焦')
  })

  test('renders cover, avatar, title, stats, detail entry and markdown description in GraphPreviewCard', () => {
    const html = wrap(createElement(GraphPreviewCard, {
      graph: sampleGraph,
      graphUuid: sampleGraph.uuid,
    }))

    expect(html).toContain('href="#graph?graphUuid=graph-1"')
    expect(html).toContain('一锅番茄面的复盘与引用')
    expect(html).toContain('>详情')
    expect(html).toContain('data-tooltip="6 人参与"')
    expect(html).toContain('data-tooltip="12 条观点"')
    expect(html).toContain('data-tooltip="19 条行动"')
    expect(html).toContain('<strong>汤底浓度</strong>')
    expect(html).toContain('创建于')
    expect(html).not.toContain('aria-')
  })

  test('renders link trigger directly when onOpen is omitted and fallback title when graph is not loaded yet', () => {
    const triggerHtml = wrap(createElement(GraphPreview, {
      graphUuid: 'graph-2',
      title: '周末徒步路线图',
    }, '周末徒步路线图'))
    expect(triggerHtml).toContain('href="#graph?graphUuid=graph-2"')
    expect(triggerHtml).toContain('data-state="closed"')

    const loadingHtml = wrap(createElement(GraphPreviewCard, {
      graphUuid: 'graph-2',
      title: '周末徒步路线图',
      loading: true,
    }))
    expect(loadingHtml).toContain('周末徒步路线图')
    expect(loadingHtml).toContain('bg-soft')
  })
})
