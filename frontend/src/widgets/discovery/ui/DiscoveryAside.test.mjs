import { describe, expect, test } from 'bun:test'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expressionKeys } from '../../../entities/expression/api/expressions.ts'
import { Discovery } from './Discovery.tsx'
import { RecentGraphsAside } from './RecentGraphsAside.tsx'
import { RecentUsersAside } from './RecentUsersAside.tsx'

const graphItems = [1, 2, 3, 4].map((index) => ({
  graph: {
    uuid: `graph-${index}`,
    ownerUuid: 'user-1',
    title: `行动图标题 ${index}`,
    description: `这是第 ${index} 张图的简介说明`,
    avatar: '',
  },
  participantCount: index + 1,
  problemCount: index * 3,
  expressionCount: index * 2,
  lastActionAt: `2026-10-0${index}T10:00:00+08:00`,
}))

const userItems = [1, 2, 3, 4].map((index) => ({
  uuid: `user-${index}`,
  name: `作者 ${index}`,
  email: '',
  avatar: '',
  bio: `这是作者 ${index} 的简介`,
  gender: 'unknown',
  activeDays: index,
  recentActionAt: `2026-10-0${index}T10:00:00+08:00`,
  citationCount: index * 3,
  expressionCount: index * 2,
  actionCount: index * 4,
  topExpressions: [],
}))

describe('RecentGraphsAside', () => {
  test('renders top 3 graphs sorted by participant count and expand trigger', () => {
    const html = renderToStaticMarkup(
      createElement(
        QueryClientProvider,
        { client: new QueryClient() },
        createElement(RecentGraphsAside, {
          items: graphItems,
          active: true,
          remote: false,
          onOpen() {},
        }),
      ),
    )

    expect(html).toContain('参与最多的引文图')
    expect(html).toContain('行动图标题 4')
    expect(html).toContain('行动图标题 2')
    expect(html).not.toContain('行动图标题 1')
    expect(html).toContain('title="展开查看全部引文图"')
    expect(html).toContain('data-state="closed"')
  })
})

describe('RecentUsersAside', () => {
  test('renders top 3 users sorted by citations and expand trigger', () => {
    const html = renderToStaticMarkup(
      createElement(
        QueryClientProvider,
        { client: new QueryClient() },
        createElement(RecentUsersAside, {
          items: userItems,
          active: true,
          remote: false,
        }),
      ),
    )

    expect(html).toContain('最多引用的用户')
    expect(html).toContain('作者 4')
    expect(html).toContain('作者 2')
    expect(html).not.toContain('作者 1')
    expect(html).toContain('title="展开查看全部用户"')
    expect(html).toContain('data-tooltip="累计被引用 12 次"')
    expect(html).toContain('data-state="closed"')
    // 简介段落位于 ProfilePreview 触发链接之外，避免阅读简介时误触资料浮层
    expect(html).toContain('<p class="mt-1 line-clamp-2')
  })
})

describe('Discovery layout and tabs', () => {
  test('keeps 观点 and 问题 in main tabs and places 参与最多的引文图 and 最多引用的用户 in the right sidebar', () => {
    const client = new QueryClient()
    const expr = {
      uuid: 'expr-1',
      graphUuid: 'graph-1',
      graphTitle: '行动图 1',
      authorUuid: 'user-1',
      author: { uuid: 'user-1', name: '作者甲', avatar: '' },
      title: '表达标题 1',
      markdown: '这是发现页的一条已发布表达',
      model: 'deepseek-reasoner',
      evidenceCount: 1,
      citationCount: 2,
      version: 1,
      createdAt: '2026-10-01T10:00:00+08:00',
      updatedAt: '2026-10-01T10:00:00+08:00',
    }
    client.setQueryData(expressionKeys.feed('', 'citations'), {
      pages: [{
        items: [expr],
        page: 1,
        pageSize: 20,
        total: 1,
        hasMore: false,
      }],
      pageParams: [1],
    })

    const html = renderToStaticMarkup(
      createElement(
        QueryClientProvider,
        { client },
        createElement(Discovery, {
          actions: [],
          graphs: [],
          users: [{ uuid: 'user-1', name: '作者甲', avatar: '', backgroundImage: '', bio: '', gender: 'unknown' }],
          active: false,
          remoteFeed: true,
          onOpenNode() {},
          onOpenGraph() {},
          onSearchGraphs() {},
        }),
      ),
    )

    const tablistHtml = html.match(/<div role="tablist"[\s\S]*?<\/div>/)?.[0] ?? ''
    expect(tablistHtml).toContain('观点')
    expect(tablistHtml).toContain('问题')
    expect(tablistHtml).not.toContain('用户')
    expect(tablistHtml).not.toContain('>图<')
    expect(html).toContain('参与最多的引文图')
    expect(html).toContain('最多引用的用户')
    expect(html).toContain('表达标题 1')
    expect(html).toContain('没有更多了')
    // 顶部筛选栏固定在列表滚动容器之外，左侧列表独立滚动且不依赖整页 sticky
    const searchPos = html.indexOf('placeholder="搜索观点标题、正文或编号"')
    const listScrollPos = html.indexOf('min-h-0 min-w-0 overflow-y-auto overscroll-contain list-scroll')
    const exprPos = html.indexOf('表达标题 1')
    expect(searchPos).toBeGreaterThan(-1)
    expect(listScrollPos).toBeGreaterThan(searchPos)
    expect(exprPos).toBeGreaterThan(listScrollPos)
    expect(html).not.toContain('--discovery-sticky-top')
  })
})
