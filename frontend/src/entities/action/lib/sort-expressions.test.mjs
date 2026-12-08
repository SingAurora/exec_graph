import { describe, expect, test } from 'bun:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { sortExpressions } from './sort-expressions.ts'
import { ExpressionSortFilter } from '../ui/ExpressionSortFilter.tsx'
import { UserSortFilter } from '../../profile/ui/UserSortFilter.tsx'

const makeNode = (uuid, number, createdAt, extra = {}) => ({
  uuid,
  graphUuid: 'graph-1',
  number,
  authorUuid: 'user-1',
  expressionTitle: `表达 ${number}`,
  expressionMarkdown: `正文 ${number}`,
  markdown: `行动 ${number}`,
  images: [],
  conversation: [],
  createdAt,
  ...extra,
})

describe('sortExpressions and sort dropdowns', () => {
  test('sorts expressions by citations, recent activity, or latest publication time', () => {
    const oldestMostCited = makeNode('n1', 1, '2026-10-01T10:00:00+08:00', { citationCount: 5 })
    const middleRecentlyRevised = makeNode('n2', 2, '2026-10-02T10:00:00+08:00', {
      citationCount: 2,
      expressionSupplement: { authorUuid: 'user-1', createdAt: '2026-10-06T12:00:00+08:00', kind: 'modify' },
    })
    const newestUncited = makeNode('n3', 3, '2026-10-05T10:00:00+08:00', { citationCount: 0 })
    const citingNode = makeNode('n4', 4, '2026-10-04T10:00:00+08:00', {
      expressionTitle: '',
      expressionMarkdown: '',
      citations: [{
        sourceUuid: 'n1',
        sourceVersion: 1,
        sourceExpressionVersionUuid: 'ev-1',
        stance: 'adopt',
        snapshot: '正文 1',
        createdAt: '2026-10-04T10:00:00+08:00',
      }],
    })
    const nodes = [oldestMostCited, middleRecentlyRevised, newestUncited]
    const allActions = [...nodes, citingNode]

    expect(sortExpressions(nodes, allActions, 'citations').map((node) => node.uuid)).toEqual(['n1', 'n2', 'n3'])
    expect(sortExpressions(nodes, allActions, 'recent').map((node) => node.uuid)).toEqual(['n2', 'n3', 'n1'])
    expect(sortExpressions(nodes, allActions, 'latest').map((node) => node.uuid)).toEqual(['n3', 'n2', 'n1'])
  })

  test('renders select triggers for expression and user sort filters with all three sort labels', () => {
    const renderExpr = (value, size) => renderToStaticMarkup(createElement(ExpressionSortFilter, { value, size, onChange() {} }))
    expect(renderExpr('citations')).toContain('title="表达排序"')
    expect(renderExpr('citations')).toContain('最多引用')
    expect(renderExpr('recent')).toContain('近期活跃')
    expect(renderExpr('latest', 'wide')).toContain('最新发布')
    expect(renderExpr('latest', 'wide')).toContain('!h-10')

    const renderUser = (value) => renderToStaticMarkup(createElement(UserSortFilter, { value, onChange() {} }))
    expect(renderUser('citations')).toContain('title="用户排序"')
    expect(renderUser('citations')).toContain('最多引用')
    expect(renderUser('recent')).toContain('近期活跃')
    expect(renderUser('latest')).toContain('最新加入')
  })
})
