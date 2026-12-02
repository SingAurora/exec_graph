import { describe, expect, test } from 'bun:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { HighlightedText } from '../../../shared/ui/HighlightedText.tsx'
import { splitSearchTerms } from '../../../shared/lib/search.ts'
import { searchActions, searchExpressions } from './search.ts'
import { searchGraphCitations, searchGraphDocuments } from '../../../features/search-graph/lib/search.ts'

function node(uuid, extra = {}) {
  return {
    uuid,
    graphUuid: 'g1',
    number: 1,
    code: 'AbCd12',
    authorUuid: 'user-1',
    title: '',
    markdown: '默认行动正文',
    objectiveMarkdown: '默认行动正文',
    expressionTitle: '',
    expressionMarkdown: '',
    images: [],
    conversation: [],
    createdAt: '2026-10-01T10:00:00+08:00',
    ...extra,
  }
}

describe('shared search terms and HighlightedText', () => {
  test('splits whitespace terms with case-insensitive deduplication and highlights multiple terms', () => {
    expect(splitSearchTerms('  番茄  chao  番茄  CHAO ')).toEqual(['番茄', 'chao'])
    const html = renderToStaticMarkup(
      createElement(HighlightedText, {
        text: '先把番茄炒出红油再焖一会',
        query: '番茄 红油',
      }),
    )
    expect(html).toContain('<mark class="rounded-sm bg-signal-soft text-signal">番茄</mark>')
    expect(html).toContain('<mark class="rounded-sm bg-signal-soft text-signal">红油</mark>')
  })
})

describe('canonical expression search', () => {
  test('matches multi-term AND across title and expression markdown, ranks title hits first, and excludes nicknames/actions', () => {
    const bodyMatch = node('n1', {
      number: 1,
      expressionTitle: '家常做法总结',
      expressionMarkdown: '先炒出沙再下番茄汤底',
      objectiveMarkdown: '加了一勺白糖',
    })
    const titleMatch = node('n2', {
      number: 2,
      expressionTitle: '番茄出沙的关键',
      expressionMarkdown: '控制中大火即可',
      createdAt: '2026-10-02T10:00:00+08:00',
    })
    const partialOnly = node('n3', {
      number: 3,
      expressionTitle: '只提到番茄',
      expressionMarkdown: '没有提到另一个词',
    })

    const results = searchExpressions([bodyMatch, titleMatch, partialOnly], [bodyMatch, titleMatch, partialOnly], '番茄 出沙')
    expect(results.map((item) => item.uuid)).toEqual(['n2', 'n1'])
    expect(searchExpressions([bodyMatch], [bodyMatch], '白糖')).toEqual([])
    expect(searchExpressions([bodyMatch], [bodyMatch], '作者昵称')).toEqual([])
  })
})

describe('canonical action search', () => {
  test('matches exact node code/number and multi-term AND objective text while excluding expressionTitle and nicknames', () => {
    const a1 = node('a1', {
      number: 3,
      code: 'Xy9Z12',
      objectiveMarkdown: '放半勺盐煮三分钟',
      expressionTitle: '盐放少一点更鲜',
    })
    const a2 = node('a2', {
      number: 12,
      code: 'Mn4P88',
      objectiveMarkdown: '加入三分钟焯好的牛肉',
    })

    expect(searchActions([a1, a2], '#12').map((item) => item.uuid)).toEqual(['a2'])
    expect(searchActions([a1, a2], 'xy9z12').map((item) => item.uuid)).toEqual(['a1'])
    expect(searchActions([a1, a2], '半勺 三分钟').map((item) => item.uuid)).toEqual(['a1'])
    expect(searchActions([a1, a2], '盐放少一点')).toEqual([])
    expect(searchActions([a1, a2], '用户昵称')).toEqual([])
  })
})

describe('graph scoped document and citation search', () => {
  test('never treats expressionTitle as action title and filters graph citations by stance and keyword', () => {
    const s = node('s1', {
      graphUuid: 'g1',
      number: 1,
      authorUuid: 'u1',
      expressionTitle: '源表达标题',
      expressionMarkdown: '热油煸香',
    })
    const t = node('t1', {
      graphUuid: 'g1',
      number: 2,
      authorUuid: 'u2',
      objectiveMarkdown: '实际尝试冷锅下料',
      expressionTitle: '不可被行动搜到的表达标题',
      expressionMarkdown: '后续新表达',
      mergedParentUuids: ['s1'],
      citations: [{
        sourceUuid: 's1',
        sourceVersion: 1,
        sourceExpressionVersionUuid: 'ev1',
        stance: 'reject',
        opinion: '冷锅容易粘底',
        snapshot: '热油煸香',
        createdAt: '2026-10-02T10:00:00+08:00',
      }],
    })

    expect(searchGraphDocuments([s, t], 'g1', '不可被行动搜到', 'objective')).toEqual([])
    expect(searchGraphDocuments([s, t], 'g1', '冷锅 下料', 'objective').map((item) => item.uuid)).toEqual(['t1'])
    expect(searchGraphCitations([s, t], 'g1', '冷锅 热油', 'reject').map((ref) => ref.uuid)).toEqual(['s1:t1'])
    expect(searchGraphCitations([s, t], 'g1', '冷锅', 'adopt')).toEqual([])
  })
})
