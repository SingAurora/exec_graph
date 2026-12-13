import { describe, expect, test } from 'bun:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ProblemSortFilter } from '../../../entities/problem/ui/ProblemSortFilter.tsx'
import { Discovery } from './Discovery.tsx'
import { DiscoveryProblemList } from './DiscoveryProblemList.tsx'

const makeBestAnswer = (overrides = {}) => ({
  uuid: 'ans-2',
  problemUuid: 'prob-1',
  graphUuid: 'graph-1',
  nodeUuid: 'node-2',
  nodeCode: 'Xyz789',
  nodeNumber: 2,
  authorUuid: 'user-2',
  author: { uuid: 'user-2', name: '喵酱不熬夜', avatar: '' },
  expressionTitle: '做法可以参考，分量得自己拿准',
  expressionSnapshot: '先炒出红油后分两次加开水，中小火慢炖。',
  citations: [],
  reviewStatus: 'accepted',
  reviewSummary: '补充了自家锅具参数，稳定性更优。',
  reviewReasoningMarkdown: '对比第 1 代最佳后胜出。',
  reviewModel: 'demo-reviewer',
  bestGeneration: 2,
  isCurrentBest: true,
  createdAt: '2026-12-08T12:45:00+08:00',
  ...overrides,
})

const makeProblem = (overrides = {}) => ({
  uuid: 'prob-1',
  graphUuid: 'graph-1',
  graphTitle: '一锅番茄面的复盘与引用',
  authorUuid: 'user-1',
  author: { uuid: 'user-1', name: '乔', avatar: '' },
  title: '如何把番茄面的汤底熬浓又不糊锅',
  ruleText: '- 记录**火候**和时间。\n- 提供对照结果。\n\n![实拍](https://example.com/example.jpg)',
  bestAnswerUuid: 'ans-2',
  bestNodeUuid: 'node-2',
  bestGeneration: 2,
  answerCount: 3,
  followerCount: 5,
  version: 1,
  bestAnswer: makeBestAnswer(),
  lastActivityAt: '2026-12-08T12:45:00+08:00',
  createdAt: '2026-12-08T12:00:00+08:00',
  updatedAt: '2026-12-08T12:45:00+08:00',
  ...overrides,
})

describe('DiscoveryProblemList', () => {
  test('places the rule summary and best expression above a compact graph and answer count footer', () => {
    const html = renderToStaticMarkup(createElement(DiscoveryProblemList, {
      problems: [
        makeProblem(),
        makeProblem({
          uuid: 'prob-2',
          kind: 'discuss',
          title: '带饭第二天复热怎么避免青菜发黄变软',
          graphUuid: 'graph-2',
          graphTitle: '一周便当记录',
          bestAnswerUuid: undefined,
          bestNodeUuid: undefined,
          bestGeneration: 0,
          answerCount: 0,
          followerCount: 0,
          bestAnswer: undefined,
          ruleText: '收集实测有效的选菜与装盒细节。',
        }),
      ],
      active: true,
      onOpenProblem() {},
      onOpenGraph() {},
    }))
    const [answered, unanswered] = html.match(/<article[\s\S]*?<\/article>/g)
    expect(answered).toContain('如何把番茄面的汤底熬浓又不糊锅')
    expect(answered).toContain('data-problem-kind="define"')
    expect(answered).toContain('定义型')
    expect(answered).toContain('记录火候和时间。 提供对照结果。')
    expect(answered.indexOf('记录火候和时间。')).toBeLessThan(answered.indexOf('>最佳</span>'))
    expect(answered).toContain('喵酱不熬夜')
    expect(answered).toContain('做法可以参考，分量得自己拿准')
    expect(answered).toMatch(/<footer[^>]*>[\s\S]*一锅番茄面的复盘与引用[\s\S]*data-tooltip="5 人关注"[^>]*>[\s\S]*<\/svg>5<\/span>[\s\S]*data-tooltip="3 条有效回答"[^>]*>[\s\S]*<\/svg>3<\/span><\/span><\/footer>/)

    expect(unanswered).toContain('data-problem-kind="discuss"')
    expect(unanswered).toContain('交流型')
    expect(unanswered).toContain('收集实测有效的选菜与装盒细节。')
    expect(unanswered).not.toContain('>最佳</span>')
    expect(unanswered).not.toContain('>最新</span>')

    const answeredDiscussHtml = renderToStaticMarkup(createElement(DiscoveryProblemList, {
      problems: [makeProblem({ uuid: 'prob-3', kind: 'discuss' })],
      active: true,
      onOpenProblem() {},
      onOpenGraph() {},
    }))
    expect(answeredDiscussHtml).toContain('>最新</span>')
    expect(answeredDiscussHtml).not.toContain('>最佳</span>')
    expect(unanswered).toMatch(/<footer[^>]*>[\s\S]*一周便当记录[\s\S]*data-tooltip="0 人关注"[^>]*>[\s\S]*<\/svg>0<\/span>[\s\S]*data-tooltip="0 条有效回答"[^>]*>[\s\S]*<\/svg>0<\/span><\/span><\/footer>/)

    for (const hiddenDetail of ['须引用当前最佳', '自由引用', '代最佳', '**火候**', '实拍', 'example.jpg', '节点 Xyz789', '先炒出红油后分两次加开水', '发起于', '最近演进', '待首答']) {
      expect(html).not.toContain(hiddenDetail)
    }
  })

  test('renders empty search state and ProblemSortFilter options', () => {
    const emptySearchHtml = renderToStaticMarkup(createElement(DiscoveryProblemList, {
      problems: [],
      searchQuery: '不存在的关键词',
      active: true,
      onOpenProblem() {},
      onOpenGraph() {},
    }))
    expect(emptySearchHtml).toContain('没有找到匹配的问题')
    expect(emptySearchHtml).not.toContain('aria-')

    const renderSort = (value) => renderToStaticMarkup(createElement(ProblemSortFilter, {
      value,
      onChange() {},
    }))
    expect(renderSort('answers')).toContain('title="问题排序"')
    expect(renderSort('answers')).toContain('最多回答')
    expect(renderSort('recent')).toContain('最新演进')
  })

  test('renders Discovery search and sort on a dedicated row with search on the left and sort on the right', () => {
    const html = renderToStaticMarkup(
      createElement(
        QueryClientProvider,
        { client: new QueryClient() },
        createElement(Discovery, {
          actions: [],
          problems: [],
          graphs: [],
          users: [],
          active: true,
          onOpenNode() {},
          onOpenGraph() {},
        }),
      ),
    )
    const tabsEnd = html.indexOf('问题</span></button>')
    const searchPos = html.indexOf('placeholder="搜索观点标题或正文"')
    const sortPos = html.indexOf('title="观点排序"')
    expect(tabsEnd).toBeGreaterThan(-1)
    expect(searchPos).toBeGreaterThan(tabsEnd)
    expect(sortPos).toBeGreaterThan(searchPos)
    expect(html).toContain('h-10 w-full px-3')
  })
})
