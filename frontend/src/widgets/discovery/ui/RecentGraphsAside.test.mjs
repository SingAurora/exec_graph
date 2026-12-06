import { describe, expect, test } from 'bun:test'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { feedKeys } from '../../../entities/action/api/feed.ts'
import { Discovery } from './Discovery.tsx'
import { AllGraphsPanel, RecentGraphsAside } from './RecentGraphsAside.tsx'

const items = [1, 2, 3, 4, 5].map((index) => ({
  graph: {
    uuid: `graph-${index}`,
    ownerUuid: 'user-1',
    title: `行动图标题 ${index}`,
    description: `这是第 ${index} 张图的简介说明`,
    avatar: '',
  },
  participantCount: index + 1,
  actionCount: index * 3,
  expressionCount: index * 2,
  lastActionAt: `2026-10-0${index}T10:00:00+08:00`,
}))

describe('RecentGraphsAside', () => {
  test('renders top 3 active graphs without collapsed search input and properly clamps summaries to 2 lines', () => {
    const html = renderToStaticMarkup(
      createElement(
        QueryClientProvider,
        { client: new QueryClient() },
        createElement(RecentGraphsAside, {
          items,
          active: true,
          remote: false,
          onOpen() {},
        }),
      ),
    )

    expect(html).toContain('近期活跃的图')
    expect(html).toContain('divide-y divide-line/50')
    expect(html).toContain('group-hover:text-signal')
    expect(html).toContain('group-hover:text-ink')
    expect(html).toContain('line-clamp-2')
    expect(html).not.toContain('line-clamp-2 block')
    expect(html).not.toContain('<input')
    expect(html).not.toContain('搜索图')
    expect(html).toContain('行动图标题 1')
    expect(html).toContain('这是第 1 张图的简介说明')
    expect(html).toContain('行动图标题 2')
    expect(html).toContain('这是第 2 张图的简介说明')
    expect(html).toContain('行动图标题 3')
    expect(html).toContain('这是第 3 张图的简介说明')
    expect(html).not.toContain('行动图标题 4')
    expect(html).not.toContain('这是第 4 张图的简介说明')
    expect(html).not.toContain('行动图标题 5')
    expect(html).not.toContain('这是第 5 张图的简介说明')
    expect(html).toContain('data-tooltip="2 人参与"')
    expect(html).toContain('title="最近活跃 ')
    expect(html).not.toContain('最近行动')
    expect(html).not.toContain('title="2 人参与"')
    expect(html).toContain('lucide-users-round')
    expect(html).not.toContain('>2 人参与<')
    expect(html).toContain('title="展开查看全部行动图"')
    expect(html).toContain('全部')
    expect(html).not.toContain('(5)')
    expect(html).toContain('data-state="closed"')
  })
})

describe('AllGraphsPanel', () => {
  test('renders search bar and all graphs without total count label', () => {
    const html = renderToStaticMarkup(
      createElement(AllGraphsPanel, {
        items,
        keyword: '',
        loading: false,
        hasMore: true,
        loadingMore: false,
        onKeywordChange() {},
        onLoadMore() {},
        onSelect() {},
        onClose() {},
      }),
    )

    expect(html).toContain('全部行动图')
    expect(html).toContain('<input')
    expect(html).toContain('搜索行动图')
    expect(html).toContain('按回车搜索')
    expect(html).not.toContain('共 5 个')
    for (const index of [1, 2, 3, 4, 5]) {
      expect(html).toContain(`行动图标题 ${index}`)
      expect(html).toContain(`这是第 ${index} 张图的简介说明`)
    }
    expect(html).toContain('data-tooltip="2 人参与"')
    expect(html).toContain('data-tooltip="3 条行动"')
    expect(html).toContain('data-tooltip="2 条表达"')
    expect(html).not.toContain('title="2 人参与"')
    expect(html).not.toContain('title="3 条行动"')
    expect(html).not.toContain('title="2 条表达"')
    expect(html).toContain('lucide-users-round')
    expect(html).toContain('lucide-footprints')
    expect(html).toContain('lucide-message-circle')
    expect(html).not.toContain('>2 人参与<')
    expect(html).not.toContain('>3 条行动<')
    expect(html).not.toContain('>2 条表达<')
    expect(html).toContain('最近活跃 ')
    expect(html).not.toContain('最近行动 ')
    expect(html).toContain('divide-y divide-line/60')
    const listHtml = html.match(/<div class="divide-y divide-line\/60">[\s\S]*?<\/div>/)?.[0] ?? ''
    expect(listHtml).toContain('group-hover:text-signal')
    expect(listHtml).toContain('group-hover:text-ink')
    expect(listHtml).not.toContain('hover:bg-soft')
    expect(html).toContain('加载更多')
    expect(html).not.toContain('aria-')
  })
})

describe('Discovery expressions list end', () => {
  test('renders shared 没有更多了 marker when remote expression feed has no more pages', () => {
    const client = new QueryClient()
    const node = {
      uuid: 'node-1',
      graphUuid: 'graph-1',
      number: 1,
      authorUuid: 'user-1',
      title: '行动 1',
      expressionTitle: '表达标题 1',
      expressionMarkdown: '这是发现页的一条已发布表达',
      markdown: '行动 1',
      images: [],
      conversation: [],
      createdAt: '2026-10-01T10:00:00+08:00',
    }
    client.setQueryData(feedKeys.feed('expressions'), {
      pages: [{
        items: [node],
        actions: [node],
        graphs: [{
          uuid: 'graph-1',
          version: 1,
          ownerUuid: 'user-1',
          title: '行动图 1',
          description: '',
          avatar: '',
        }],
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
          showRecentGraphs: false,
          onOpenNode() {},
          onOpenGraph() {},
          onSearchGraphs() {},
        }),
      ),
    )

    expect(html).toContain('表达')
    expect(html).toContain('用户')
    expect(html).not.toContain('引用</span>')
    expect(html).toMatch(/<button[^>]*data-active="true"[^>]*>最多引用<\/button>/)
    expect(html).toMatch(/<button[^>]*data-active="false"[^>]*>近期活跃<\/button>/)
    expect(html.indexOf('最多引用')).toBeLessThan(html.indexOf('近期活跃'))
    expect(html).not.toContain('>最新<')
    expect(html).toContain('表达标题 1')
    expect(html).toContain('没有更多了')
  })
})
