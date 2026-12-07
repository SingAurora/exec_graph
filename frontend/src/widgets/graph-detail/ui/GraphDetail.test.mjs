import { describe, expect, test } from 'bun:test'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { ToastProvider } from '../../../shared/ui/toast/Toast.tsx'
import { TooltipProvider } from '../../../shared/ui/tooltip/Tooltip.tsx'
import { GraphHeader } from '../../../entities/graph/ui/GraphHeader.tsx'
import { GraphDetail } from './GraphDetail.tsx'

const graph = {
  uuid: 'graph-1',
  title: '一锅番茄面的复盘与引用',
  description: '记录不同煮面做法的效果差异。',
  descriptionMarkdown: false,
  avatar: '',
  backgroundImage: '',
  ownerUuid: 'user-1',
  participantUuids: ['user-1'],
  createdAt: '2026-12-01T08:00:00+08:00',
  version: 1,
}

const users = [{
  uuid: 'user-1',
  name: '乔',
  avatar: '',
  backgroundImage: '',
  bio: '',
  gender: 'unknown',
}]

const actions = [{
  uuid: 'node-1',
  graphUuid: 'graph-1',
  number: 1,
  authorUuid: 'user-1',
  title: '先炒蛋再下番茄',
  expressionTitle: '先炒蛋再下番茄的顺序更稳',
  expressionMarkdown: '蛋先盛出再炒番茄出汁，成品不容易散。',
  markdown: '先炒蛋再下番茄出汁。',
  images: [],
  conversation: [],
  createdAt: '2026-12-01T08:30:00+08:00',
  expressionStatus: 'published',
  nodeReady: true,
}]

describe('GraphDetail natural scroll & right-aligned explore tab', () => {
  test('places 探索 on the far right, removes fit/scroll-rail wrappers, keeps two-row search and sticky aside', () => {
    const client = new QueryClient()
    const html = renderToStaticMarkup(createElement(
      QueryClientProvider,
      { client },
      createElement(
        ToastProvider,
        null,
        createElement(
          TooltipProvider,
          null,
          createElement(GraphDetail, {
            graph,
            active: true,
            currentUserUuid: 'user-1',
            users,
            actions,
            following: false,
            onCreateAction() {},
            onContinueAction() {},
            onOpenActionArchive() {},
            onUpdateGraph() {},
            onEditExpression() {},
            onPublishNodeDocument: async () => {},
            onDeleteNode: async () => {},
            onDeleteGraph: async () => true,
            onSetGraphFollow: () => true,
          }),
        ),
      ),
    ))

    const exprTabPos = html.indexOf('role="tab"')
    const settingsPos = html.indexOf('设置')
    const explorePos = html.indexOf('探索')
    const secondRowPos = html.indexOf('mt-3 grid grid-cols-[minmax(0,1fr)_220px]')
    const searchPos = html.indexOf('placeholder="搜索表达标题或正文"')
    const sortCitationsPos = html.indexOf('最多引用')

    expect(exprTabPos).toBeGreaterThan(-1)
    expect(settingsPos).toBeGreaterThan(exprTabPos)
    expect(explorePos).toBeGreaterThan(settingsPos)
    expect(secondRowPos).toBeGreaterThan(explorePos)
    expect(searchPos).toBeGreaterThan(secondRowPos)
    expect(sortCitationsPos).toBeGreaterThan(searchPos)

    expect(html).toMatch(/role="tab"[^>]*ml-auto[^>]*>.*?探索/)
    expect(html).toContain('sticky top-[var(--graph-sticky-top)]')
    expect(html).toContain('h-10 w-full px-3')
    expect(html).not.toContain('重新铺满')
    expect(html).not.toContain('在此滚动页面')
    expect(html).not.toContain('overflow-y-auto overscroll-contain pr-2')
  })

  test('GraphHeader renders full cover by default and compact single-row bar when compact is true', () => {
    const fullHtml = renderToStaticMarkup(createElement(GraphHeader, {
      graph,
      participantCount: 3,
      expressionCount: 5,
      actions: createElement('button', { type: 'button' }, '创建新节点'),
    }))
    expect(fullHtml).toContain('min-h-[240px]')
    expect(fullHtml).toContain('一锅番茄面的复盘与引用')
    expect(fullHtml).toContain('创建新节点')

    const compactHtml = renderToStaticMarkup(createElement(GraphHeader, {
      graph,
      participantCount: 3,
      expressionCount: 5,
      compact: true,
      actions: createElement('button', { type: 'button' }, '创建新节点'),
    }))
    expect(compactHtml).not.toContain('min-h-[240px]')
    expect(compactHtml).toContain('min-h-[52px]')
    expect(compactHtml).toContain('一锅番茄面的复盘与引用')
    expect(compactHtml).toContain('3')
    expect(compactHtml).toContain('5')
    expect(compactHtml).toContain('创建新节点')
  })
})
