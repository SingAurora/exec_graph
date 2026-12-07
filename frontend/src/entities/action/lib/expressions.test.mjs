import { describe, expect, test } from 'bun:test'
import { canEditActionExpression, getActionExpression, getActionExpressionNodes, updateActionExpression } from './expressions.ts'

function node(id, parentUuid, expressionMarkdown, extra = {}) {
  return { uuid: id, id, graphUuid: 'graph', number: Number(id) || 1, parentUuid, expressionMarkdown, authorUuid: id, title: id, markdown: '行动', objectiveMarkdown: '行动', images: [], conversation: [], createdAt: `2026-10-0${id}T12:00:00+08:00`, ...extra }
}

describe('node expressions', () => {
  test('reads only the current node expression and never inherits the parent', () => {
    const root = node('1', undefined, '父节点表达')
    const child = node('2', '1', undefined)
    expect(getActionExpression([root, child], '2')).toEqual({ markdown: '', sourceNode: child })
    expect(getActionExpression([root, child], '1').markdown).toBe('父节点表达')
  })

  test('clearing and updating stay on the current node and allow continued parent nodes', () => {
    const root = node('1', undefined, '父节点表达')
    const child = node('2', '1', '自己的表达')
    expect(canEditActionExpression([root, child], '1')).toBe(true)
    expect(canEditActionExpression([root, child], '2')).toBe(true)
    const updatedRoot = updateActionExpression([root, child], '1', '修改后的父表达', { authorUuid: '1', createdAt: '2026-10-03T12:00:00+08:00' })
    expect(updatedRoot.find((item) => item.uuid === '1').expressionMarkdown).toBe('修改后的父表达')
    expect(updatedRoot.find((item) => item.uuid === '2').expressionMarkdown).toBe('自己的表达')
    const updated = updateActionExpression([root, child], '2', '新的表达', { authorUuid: '2', createdAt: '2026-10-03T12:00:00+08:00' })
    expect(updated.find((item) => item.uuid === '2').expressionMarkdown).toBe('新的表达')
    const cleared = updateActionExpression(updated, '2', '', { authorUuid: '2', createdAt: '2026-10-04T12:00:00+08:00' })
    expect(cleared.find((item) => item.uuid === '2').expressionMarkdown).toBe('')
    expect(cleared.find((item) => item.uuid === '1').expressionMarkdown).toBe('父节点表达')
  })

  test('returns only terminal expression nodes', () => {
    const nodes = [node('1'), node('2', '1'), node('3'), node('4', '3')]
    expect(getActionExpressionNodes(nodes).map((item) => item.uuid)).toEqual(['4', '2'])
  })
})
