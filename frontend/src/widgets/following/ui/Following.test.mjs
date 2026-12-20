import { describe, expect, test } from 'bun:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { TooltipProvider } from '../../../shared/ui/tooltip/Tooltip.tsx'
import { followingTabKeys } from '../../../entities/following/api/following.ts'
import { Following } from './Following.tsx'

function renderFollowing(client, props) {
  return renderToStaticMarkup(
    createElement(
      QueryClientProvider,
      { client },
      createElement(
        TooltipProvider,
        null,
        createElement(Following, {
          scope: 'me-1',
          active: true,
          sources: { userUuids: ['u-2'], graphUuids: ['g-1'], problemUuids: ['p-1'], users: [] },
          onOpenGraph() {},
          onOpenProblem() {},
          onOpenNode() {},
          onSetGraphFollow: () => true,
          onSetUserFollow: () => true,
          onSetProblemFollow: () => true,
          ...props,
        }),
      ),
    ),
  )
}

describe('Following feed & notifications', () => {
  test('marks both expression_published and problem_answer_accepted notifications unread in expressions tab', () => {
    const client = new QueryClient()
    client.setQueryData(['notifications', 'unread'], {
      items: [
        {
          uuid: 'n-1',
          type: 'expression_published',
          read: false,
          graphUuid: 'g-1',
          nodeUuid: 'expr-graph',
          title: '图内新观点',
          excerpt: '来自关注的引文图',
          createdAt: '2026-12-20T10:00:00+08:00',
        },
        {
          uuid: 'n-2',
          type: 'problem_answer_accepted',
          read: false,
          graphUuid: 'g-1',
          nodeUuid: 'expr-prob',
          problemUuid: 'p-1',
          title: '问题新回答',
          excerpt: '来自关注的问题',
          createdAt: '2026-12-20T09:00:00+08:00',
        },
      ],
      total: 2,
      unreadCount: 2,
      unreadExpressionCount: 2,
      unreadCitationCount: 0,
      page: 1,
      pageSize: 20,
    })
    client.setQueryData(followingTabKeys.expressions('me-1'), {
      items: [
        {
          uuid: 'expr-graph',
          graphUuid: 'g-1',
          number: 1,
          authorUuid: 'u-2',
          author: { uuid: 'u-2', name: '林深', email: '', gender: 'unknown', bio: '', avatar: '', activeDays: 0 },
          markdown: '来自关注图的观点正文',
          expressionTitle: '图内新观点',
          expressionMarkdown: '来自关注图的观点正文',
          images: [],
          createdAt: '2026-12-20T10:00:00+08:00',
          version: 1,
        },
        {
          uuid: 'expr-prob',
          graphUuid: 'g-1',
          number: 2,
          authorUuid: 'u-3',
          author: { uuid: 'u-3', name: '乔', email: '', gender: 'unknown', bio: '', avatar: '', activeDays: 0 },
          markdown: '来自关注问题的回答',
          expressionTitle: '问题新回答',
          expressionMarkdown: '来自关注问题的回答',
          images: [],
          createdAt: '2026-12-20T09:00:00+08:00',
          version: 1,
        },
      ],
      actions: [],
      graphs: [{ uuid: 'g-1', ownerUuid: 'u-2', participantUuids: [], title: '原神细节图', description: '', version: 1, createdAt: '2026-12-20T08:00:00+08:00', updatedAt: '2026-12-20T08:00:00+08:00' }],
      total: 2,
      hasMore: false,
    })

    const html = renderFollowing(client, { initialTab: 'expressions' })
    expect(html).toContain('title="关注动态来源帮助"')
    expect(html).toContain('图内新观点')
    expect(html).toContain('问题新回答')
    expect(html.match(/title="未读通知"/g)?.length).toBe(2)
  })

  test('renders 引用了你 badge for citations targeting current user including cross-graph citations, and matches per-citation unread dots', () => {
    const client = new QueryClient()
    client.setQueryData(['notifications', 'unread'], {
      items: [
        {
          uuid: 'n-c1',
          type: 'citation_created',
          read: false,
          graphUuid: 'g-2',
          nodeUuid: 'expr-target-1',
          sourceNodeUuid: 'expr-mine',
          title: '引用：我的观察',
          excerpt: '跨图补充验证',
          createdAt: '2026-12-20T11:00:00+08:00',
        },
      ],
      total: 1,
      unreadCount: 1,
      unreadExpressionCount: 0,
      unreadCitationCount: 1,
      page: 1,
      pageSize: 20,
    })

    const myExpr = {
      uuid: 'expr-mine',
      graphUuid: 'g-1',
      number: 1,
      authorUuid: 'me-1',
      author: { uuid: 'me-1', name: '我', email: '', gender: 'unknown', bio: '', avatar: '', activeDays: 0 },
      markdown: '我的观点正文',
      expressionTitle: '我的观察',
      expressionMarkdown: '我的观点正文',
      images: [],
      createdAt: '2026-12-19T10:00:00+08:00',
      version: 1,
    }
    const thirdExpr = {
      uuid: 'expr-third',
      graphUuid: 'g-2',
      number: 2,
      authorUuid: 'u-3',
      author: { uuid: 'u-3', name: '路人丙', email: '', gender: 'unknown', bio: '', avatar: '', activeDays: 0 },
      markdown: '第三方观点正文',
      expressionTitle: '第三方观点',
      expressionMarkdown: '第三方观点正文',
      images: [],
      createdAt: '2026-12-19T09:00:00+08:00',
      version: 1,
    }
    const targetExpr = {
      uuid: 'expr-target-1',
      graphUuid: 'g-2',
      number: 3,
      authorUuid: 'u-2',
      author: { uuid: 'u-2', name: '林深', email: '', gender: 'unknown', bio: '', avatar: '', activeDays: 0 },
      markdown: '引用方正文',
      expressionTitle: '跨图回应观点',
      expressionMarkdown: '引用方正文',
      images: [],
      createdAt: '2026-12-20T11:00:00+08:00',
      version: 1,
    }

    client.setQueryData(followingTabKeys.citations('me-1'), {
      items: [targetExpr],
      actions: [myExpr, thirdExpr, targetExpr],
      references: [
        {
          uuid: 'cite-1',
          source: myExpr,
          target: targetExpr,
          sameAuthor: false,
          incorporated: true,
          isCitation: true,
          stance: 'adopt',
          opinion: '跨图补充验证',
          snapshot: '我的观点正文',
          createdAt: '2026-12-20T11:00:00+08:00',
        },
        {
          uuid: 'cite-2',
          source: thirdExpr,
          target: targetExpr,
          sameAuthor: false,
          incorporated: true,
          isCitation: true,
          stance: 'doubt',
          opinion: '对第三方结论提出边界质疑',
          snapshot: '第三方观点正文',
          createdAt: '2026-12-20T10:30:00+08:00',
        },
      ],
      graphs: [
        { uuid: 'g-1', ownerUuid: 'me-1', participantUuids: [], title: '原图', description: '', version: 1, createdAt: '2026-12-19T08:00:00+08:00', updatedAt: '2026-12-19T08:00:00+08:00' },
        { uuid: 'g-2', ownerUuid: 'u-2', participantUuids: [], title: '新图', description: '', version: 1, createdAt: '2026-12-19T08:00:00+08:00', updatedAt: '2026-12-19T08:00:00+08:00' },
      ],
      total: 2,
      hasMore: false,
    })

    const html = renderFollowing(client, { initialTab: 'citations' })
    const articles = html.match(/<article[\s\S]*?<\/article>/g) ?? []
    expect(articles.length).toBe(2)
    expect(articles[0]).toContain('data-cited-me-badge')
    expect(articles[0]).toContain('引用了你')
    expect(articles[0]).toContain('title="未读通知"')
    expect(articles[1]).not.toContain('data-cited-me-badge')
    expect(articles[1]).not.toContain('title="未读通知"')
  })
})
