import { describe, expect, test } from 'bun:test'
import { getActionExpression, getActionExpressionNodes } from './expressions.ts'

function node(id, parentUuid, expressionMarkdown, extra = {}) {
  return { uuid: id, id, graphUuid: 'graph', number: Number(id) || 1, parentUuid, expressionMarkdown, authorUuid: id, title: id, markdown: '行动', images: [], createdAt: `2026-10-0${id}T12:00:00+08:00`, ...extra }
}

describe('node expressions', () => {
  test('reads only the current node expression and never inherits the parent', () => {
    const root = node('1', undefined, '父节点表达')
    const child = node('2', '1', undefined)
    expect(getActionExpression([root, child], '2')).toEqual({ markdown: '' })
    expect(getActionExpression([root, child], '1').markdown).toBe('父节点表达')
  })

  test('returns only terminal expression nodes', () => {
    const nodes = [node('1'), node('2', '1'), node('3'), node('4', '3')]
    expect(getActionExpressionNodes(nodes).map((item) => item.uuid)).toEqual(['4', '2'])
  })
})
