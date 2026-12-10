import { describe, expect, test } from 'bun:test'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expressionKeys } from '../../../entities/expression/api/expressions.ts'
import { Discovery } from './Discovery.tsx'
import { DiscoveryGraphList } from './DiscoveryGraphList.tsx'

const items = [1, 2, 3].map((index) => ({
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

describe('DiscoveryGraphList', () => {
  test('renders public graphs with title, clamped summary, metrics and list end', () => {
    const html = renderToStaticMarkup(
      createElement(DiscoveryGraphList, {
        items,
        active: true,
        hasMore: false,
        onOpenGraph() {},
      }),
    )

    expect(html).toContain('行动图标题 1')
    expect(html).toContain('这是第 1 张图的简介说明')
    expect(html).toContain('行动图标题 3')
    expect(html).toContain('data-tooltip="2 人参与"')
    expect(html).toContain('data-tooltip="2 条表达"')
    expect(html).toContain('最近活跃 ')
    expect(html).toContain('line-clamp-2')
    expect(html).toContain('没有更多了')
    expect(html).not.toContain('aria-')
  })

  test('renders search empty state when keyword has no match', () => {
    const html = renderToStaticMarkup(
      createElement(DiscoveryGraphList, {
        items: [],
        searchQuery: '不存在的图',
        active: true,
        onOpenGraph() {},
      }),
    )

    expect(html).toContain('没有找到匹配的行动图')
    expect(html).toContain('换个关键词试试')
  })
})

describe('Discovery tabs and expressions list end', () => {
  test('places 图 tab to the right of 用户 without a separate sidebar and renders 没有更多了', () => {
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
    expect(tablistHtml).toContain('表达')
    expect(tablistHtml).toContain('问题')
    expect(tablistHtml).toContain('用户')
    expect(tablistHtml).toContain('图')
    expect(tablistHtml.indexOf('用户')).toBeLessThan(tablistHtml.indexOf('>图<'))
    expect(html).not.toContain('近期活跃的图')
    expect(html).toContain('title="表达排序"')
    expect(html).toContain('最多引用')
    expect(html).toContain('表达标题 1')
    expect(html).toContain('没有更多了')
  })
})
