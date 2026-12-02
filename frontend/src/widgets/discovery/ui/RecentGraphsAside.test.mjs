import { describe, expect, test } from 'bun:test'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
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
  test('renders top 3 active graphs in sidebar and shows total count expand trigger', () => {
    const html = renderToStaticMarkup(
      createElement(
        QueryClientProvider,
        { client: new QueryClient() },
        createElement(RecentGraphsAside, {
          items,
          active: true,
          remote: false,
          onOpen() {},
          onSearchAll() {},
        }),
      ),
    )

    expect(html).toContain('近期活跃的图')
    expect(html).toContain('行动图标题 1')
    expect(html).toContain('行动图标题 2')
    expect(html).toContain('行动图标题 3')
    expect(html).not.toContain('行动图标题 4')
    expect(html).not.toContain('行动图标题 5')
    expect(html).toContain('title="展开查看全部 5 个行动图"')
    expect(html).toContain('全部')
    expect(html).toContain('(5)')
    expect(html).toContain('data-state="closed"')
  })
})

describe('AllGraphsPanel', () => {
  test('renders all graphs with option-2 hover classes, stats, and optional load more', () => {
    const html = renderToStaticMarkup(
      createElement(AllGraphsPanel, {
        items,
        total: 5,
        totalAll: 5,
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
    expect(html).toContain('共 5 个')
    for (const index of [1, 2, 3, 4, 5]) {
      expect(html).toContain(`行动图标题 ${index}`)
      expect(html).toContain(`这是第 ${index} 张图的简介说明`)
    }
    expect(html).toContain('2 人参与')
    expect(html).toContain('3 条行动')
    expect(html).toContain('2 条表达')
    const listHtml = html.match(/<div class="divide-y divide-line\/60">[\s\S]*?<\/div>/)?.[0] ?? ''
    expect(listHtml).toContain('group-hover:text-signal')
    expect(listHtml).toContain('group-hover:text-ink')
    expect(listHtml).not.toContain('hover:bg-soft')
    expect(html).toContain('加载更多')
    expect(html).not.toContain('aria-')
  })
})
