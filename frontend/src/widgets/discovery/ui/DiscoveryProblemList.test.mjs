import { describe, expect, test } from 'bun:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { ProblemSortFilter } from '../../../entities/problem/ui/ProblemSortFilter.tsx'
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
  descriptionMarkdown: '总结稳定不糊锅、汤底醇厚的做法。',
  citationRule: 'cite_best',
  ruleText: '需结合实际操作与火候控制参数。',
  bestAnswerUuid: 'ans-2',
  bestNodeUuid: 'node-2',
  bestGeneration: 2,
  answerCount: 3,
  version: 1,
  requiredCitationNodeUuid: 'node-2',
  bestAnswer: makeBestAnswer(),
  lastActivityAt: '2026-12-08T12:45:00+08:00',
  createdAt: '2026-12-08T12:00:00+08:00',
  updatedAt: '2026-12-08T12:45:00+08:00',
  ...overrides,
})

describe('DiscoveryProblemList', () => {
  test('renders problem title, rule badge, best answer summary, graph link, and metrics without aria or nested buttons', () => {
    const html = renderToStaticMarkup(createElement(DiscoveryProblemList, {
      problems: [
        makeProblem(),
        makeProblem({
          uuid: 'prob-2',
          title: '带饭第二天复热怎么避免青菜发黄变软',
          graphUuid: 'graph-2',
          graphTitle: '一周便当记录',
          citationRule: 'open',
          bestAnswerUuid: undefined,
          bestNodeUuid: undefined,
          bestGeneration: 0,
          answerCount: 0,
          bestAnswer: undefined,
          descriptionMarkdown: '收集实测有效的选菜与装盒细节。',
        }),
      ],
      active: true,
      onOpenProblem() {},
      onOpenGraph() {},
    }))

    expect(html).toContain('如何把番茄面的汤底熬浓又不糊锅')
    expect(html).toContain('须引用当前最佳')
    expect(html).not.toContain('代最佳')
    expect(html).toContain('喵酱不熬夜')
    expect(html).toContain('节点 Xyz789')
    expect(html).toContain('做法可以参考，分量得自己拿准')
    expect(html).toContain('一锅番茄面的复盘与引用')
    expect(html).toContain('3 条有效回答')

    expect(html).toContain('带饭第二天复热怎么避免青菜发黄变软')
    expect(html).toContain('自由引用')
    expect(html).toContain('收集实测有效的选菜与装盒细节。')
    expect(html).toContain('暂无回答')
    expect(html).not.toContain('代最佳')
    expect(html).toContain('一周便当记录')
    expect(html).not.toContain('aria-')

    const cardButtons = html.match(/<button[\s\S]*?<\/button>/g) ?? []
    expect(cardButtons.every((chunk) => !chunk.includes('#graph?'))).toBe(true)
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
    expect(renderSort('recent')).toContain('title="问题排序"')
    expect(renderSort('recent')).toContain('最近演进')
    expect(renderSort('answers')).toContain('回答最多')
    expect(renderSort('latest')).toContain('最新发起')
  })
})
