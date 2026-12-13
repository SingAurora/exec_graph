import { describe, expect, test } from 'bun:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { sortExpressions } from './sort-expressions.ts'
import { ExpressionSortFilter } from '../ui/ExpressionSortFilter.tsx'
import { GraphSortFilter } from '../../graph/ui/GraphSortFilter.tsx'
import { ActionSortFilter } from '../../personal-action/ui/ActionSortFilter.tsx'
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
  test('sorts expressions by citations or latest publication time', () => {
    const oldestMostCited = makeNode('n1', 1, '2026-10-01T10:00:00+08:00', { citationCount: 5 })
    const middleCited = makeNode('n2', 2, '2026-10-02T10:00:00+08:00', { citationCount: 2 })
    const newestUncited = makeNode('n3', 3, '2026-10-05T10:00:00+08:00', { citationCount: 0 })
    const nodes = [oldestMostCited, middleCited, newestUncited]

    expect(sortExpressions(nodes, nodes, 'citations').map((node) => node.uuid)).toEqual(['n1', 'n2', 'n3'])
    expect(sortExpressions(nodes, nodes, 'latest').map((node) => node.uuid)).toEqual(['n3', 'n2', 'n1'])
  })

  test('renders select triggers for expression, graph, and user sort filters with two options each', () => {
    const renderExpr = (value, size) => renderToStaticMarkup(createElement(ExpressionSortFilter, { value, size, onChange() {} }))
    expect(renderExpr('citations')).toContain('title="观点排序"')
    expect(renderExpr('citations')).toContain('最多引用')
    expect(renderExpr('latest', 'wide')).toContain('最新发布')
    expect(renderExpr('latest', 'wide')).toContain('!h-10')

    const renderGraph = (value) => renderToStaticMarkup(createElement(GraphSortFilter, { value, onChange() {} }))
    expect(renderGraph('participants')).toContain('title="引文图排序"')
    expect(renderGraph('participants')).toContain('参与最多')
    expect(renderGraph('activity')).toContain('最近活跃')

    const renderUser = (value) => renderToStaticMarkup(createElement(UserSortFilter, { value, onChange() {} }))
    expect(renderUser('citations')).toContain('title="用户排序"')
    expect(renderUser('citations')).toContain('最多引用')
    expect(renderUser('recent')).toContain('最近活跃')

    const renderAction = (value) => renderToStaticMarkup(createElement(ActionSortFilter, { value, onChange() {} }))
    expect(renderAction('supports')).toContain('title="行动排序"')
    expect(renderAction('supports')).toContain('最多支撑')
    expect(renderAction('latest')).toContain('最新记录')
  })
})
