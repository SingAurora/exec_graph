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
  test('renders icon metrics with tooltips, adoption rate, up to 2 top expressions, and localized hover styles', () => {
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

    const user1Html = html.match(/<li[^>]*data-user-id="user-1"[\s\S]*?<\/li>/)?.[0] ?? ''
    const user2Html = html.match(/<li[^>]*data-user-id="user-2"[\s\S]*?<\/li>/)?.[0] ?? ''

    expect(user1Html).toContain('作者甲')
    expect(user1Html).toContain('长期研究')
    expect(user1Html).toContain('<mark class="rounded-sm bg-signal-soft text-signal">火候</mark>')
    expect(user1Html).toContain('data-tooltip="7 次被引用"')
    expect(user1Html).toContain('lucide-link2')
    expect(user1Html).toContain('71%')
    expect(user1Html).toContain('lucide-check')
    expect(user1Html).toContain('data-tooltip="认可率 71%（认可 5 · 质疑 2）"')
    expect(user1Html).not.toContain('反对 0')
    expect(user1Html).toContain('data-tooltip="4 条表达"')
    expect(user1Html).toContain('lucide-message-circle')
    expect(user1Html).not.toContain('被引用 7 次')
    expect(user1Html).not.toContain('>认可 5<')
    expect(user1Html).not.toContain('>4 条表达<')
    expect(user1Html).not.toContain('group-hover:text-signal')
    expect(user1Html).toContain('hover:text-signal')
    expect(user1Html).toContain('番茄炒蛋实验')
    expect(user1Html).toContain('先炒出沙再回锅')
    expect(user1Html).toContain('data-tooltip="4 次被引用"')
    expect(user1Html).toContain('红烧肉火候')
    expect(user1Html).toContain('冰糖炒至枣红微泡时下肉')
    expect(user1Html).not.toContain('不应展示第三条')
    expect(user1Html).not.toContain('关注用户')
    expect(user1Html).not.toContain('已关注')

    expect(user2Html).toContain('作者乙')
    expect(user2Html).toContain('暂无简介')
    expect(user2Html).toContain('data-tooltip="0 次被引用"')
    expect(user2Html).not.toContain('%')
    expect(user2Html).toContain('data-tooltip="1 条表达"')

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
