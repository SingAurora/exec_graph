import { describe, expect, test } from 'bun:test'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { ToastProvider } from '../../../shared/ui/toast/Toast.tsx'
import { TooltipProvider } from '../../../shared/ui/tooltip/Tooltip.tsx'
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

describe('GraphDetail two-row filter header', () => {
  test('renders tabs and fit button on the first row and wide search with sort pills on the second row', () => {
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

    const tabPos = html.indexOf('表达')
    const fitButtonPos = html.indexOf('重新铺满')
    const secondRowPos = html.indexOf('mt-3 grid grid-cols-[minmax(0,1fr)_220px]')
    const searchPos = html.indexOf('placeholder="搜索表达标题或正文"')
    const sortCitationsPos = html.indexOf('最多引用')
    const sortRecentPos = html.indexOf('近期活跃')

    expect(tabPos).toBeGreaterThan(-1)
    expect(fitButtonPos).toBeGreaterThan(tabPos)
    expect(secondRowPos).toBeGreaterThan(fitButtonPos)
    expect(searchPos).toBeGreaterThan(secondRowPos)
    expect(sortCitationsPos).toBeGreaterThan(searchPos)
    expect(sortRecentPos).toBeGreaterThan(sortCitationsPos)
    expect(html).toContain('h-10 w-full px-3')
  })
})
