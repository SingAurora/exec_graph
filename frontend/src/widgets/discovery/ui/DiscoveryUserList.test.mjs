import { describe, expect, test } from 'bun:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { DiscoveryUserList } from './DiscoveryUserList.tsx'

const makeUser = (overrides = {}) => ({
  uuid: 'user-1',
  name: '作者甲',
  email: 'a@example.com',
  gender: 'unknown',
  bio: '**长期研究** 火候与调味节奏',
  avatar: '',
  activeDays: 5,
  recentActionAt: '2026-10-05T10:00:00+08:00',
  citationCount: 7,
  adoptCount: 5,
  doubtCount: 2,
  rejectCount: 0,
  expressionCount: 4,
  topExpressions: [
    {
      uuid: 'node-1',
      graphUuid: 'graph-1',
      graphTitle: '番茄炒蛋实验',
      expressionTitle: '先炒出沙再回锅',
      expressionMarkdown: '小火慢炒去皮番茄至浓稠',
      citationCount: 4,
    },
    {
      uuid: 'node-2',
      graphUuid: 'graph-2',
      graphTitle: '红烧肉火候',
      expressionTitle: '',
      expressionMarkdown: '冰糖炒至枣红微泡时下肉',
      citationCount: 3,
    },
    {
      uuid: 'node-3',
      graphUuid: 'graph-3',
      graphTitle: '第三张图',
      expressionTitle: '不应展示第三条',
      expressionMarkdown: '超出两条上限',
      citationCount: 1,
    },
  ],
  ...overrides,
})

describe('DiscoveryUserList', () => {
  test('renders author citation stats, non-zero stance counts, up to 2 top expressions without follow buttons', () => {
    const html = renderToStaticMarkup(
      createElement(DiscoveryUserList, {
        users: [
          makeUser(),
          makeUser({
            uuid: 'user-2',
            name: '作者乙',
            bio: '',
            citationCount: 0,
            adoptCount: 0,
            doubtCount: 0,
            rejectCount: 0,
            expressionCount: 1,
            recentActionAt: undefined,
            topExpressions: [],
          }),
        ],
        searchQuery: '火候',
        active: true,
        hasMore: false,
        onOpenExpression() {},
      }),
    )

    expect(html).toContain('作者甲')
    expect(html).toContain('长期研究')
    expect(html).toContain('<mark class="rounded-sm bg-signal-soft text-signal">火候</mark>')
    expect(html).toContain('被引用 7 次')
    expect(html).toContain('认可 5')
    expect(html).toContain('质疑 2')
    expect(html).not.toContain('反对 0')
    expect(html).toContain('4 条表达')
    expect(html).toContain('番茄炒蛋实验')
    expect(html).toContain('先炒出沙再回锅')
    expect(html).toContain('被引用 4 次')
    expect(html).toContain('红烧肉火候')
    expect(html).toContain('冰糖炒至枣红微泡时下肉')
    expect(html).not.toContain('不应展示第三条')
    expect(html).not.toContain('关注用户')
    expect(html).not.toContain('已关注')
    expect(html).toContain('作者乙')
    expect(html).toContain('暂无简介')
    expect(html).toContain('没有更多了')
    expect(html).not.toContain('hover:bg-soft')
    expect(html).not.toContain('line-clamp-2 block')
    const listHtml = html.match(/<ul[\s\S]*?<\/ul>/)?.[0] ?? ''
    expect(listHtml).not.toContain('aria-label')
    expect(listHtml).not.toContain('role=')
    expect(listHtml).not.toContain('focusable=')
  })

  test('renders empty state when search has no matching users', () => {
    const emptySearchHtml = renderToStaticMarkup(
      createElement(DiscoveryUserList, {
        users: [],
        searchQuery: '不存在的关键词',
        active: true,
      }),
    )
    expect(emptySearchHtml).toContain('没有找到匹配的用户')
    expect(emptySearchHtml).toContain('换个关键词试试')
  })
})
