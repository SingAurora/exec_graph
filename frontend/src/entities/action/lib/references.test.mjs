import { describe, expect, test } from 'bun:test'
import { getActionReferences, getActionSourceCitations } from './references.ts'
import { searchCitationReferences } from './search.ts'

function node(uuid, extra = {}) {
  return { uuid, graphUuid: 'graph', number: Number(uuid.at(-1)) || 1, authorUuid: 'author-' + uuid, title: uuid, markdown: 'action ' + uuid, objectiveMarkdown: 'action ' + uuid, expressionMarkdown: 'paper ' + uuid, images: [], conversation: [], createdAt: '2026-10-01T12:00:00+08:00', ...extra }
}

describe('expression citations', () => {
  test('a parent edge is continuation, not a citation', () => {
    const source = node('a1')
    const target = node('a2', { parentUuid: 'a1' })
    const [reference] = getActionReferences([source, target])
    expect(reference.isCitation).toBe(false)
    expect(reference.stance).toBeUndefined()
    expect(reference.snapshot).toBe('paper a1')
    expect(reference.incorporated).toBe(false)
  })

  test('keeps stance, opinion and the cited expression snapshot', () => {
    const source = node('a1')
    const target = node('a2', { mergedParentUuids: ['a1'], citations: [{ sourceUuid: 'a1', sourceVersion: 2, sourceExpressionVersionUuid: 'expression-1', stance: 'reject', opinion: '样本太小，不能说明稳定', snapshot: '当时看到的旧版表达', createdAt: '2026-10-02T12:00:00+08:00' }] })
    const [reference] = getActionReferences([source, target])
    expect(reference.isCitation).toBe(true)
    expect(reference.stance).toBe('reject')
    expect(reference.opinion).toBe('样本太小，不能说明稳定')
    expect(reference.snapshot).toBe('当时看到的旧版表达')
    expect(reference.incorporated).toBe(true)
  })

  test('returns only citations attached to the requested paper', () => {
    const source = node('a1')
    const target = node('a2', { mergedParentUuids: ['a1'], citations: [{ sourceUuid: 'a1', sourceVersion: 1, sourceExpressionVersionUuid: 'expression-1', stance: 'doubt', opinion: '样本太小', snapshot: 'paper a1', createdAt: '2026-10-02T12:00:00+08:00' }] })
    const citations = getActionSourceCitations([source, target], 'a2')
    expect(citations).toHaveLength(1)
    expect(citations[0].source.uuid).toBe('a1')
    expect(citations[0].stance).toBe('doubt')
    expect(citations[0].opinion).toBe('样本太小')
    expect(citations[0].incorporated).toBe(true)
  })

  test('ignores citations to expressions outside the same graph', () => {
    const source = node('a1', { graphUuid: 'other' })
    const target = node('a2', { mergedParentUuids: ['a1'] })
    expect(getActionReferences([source, target])).toEqual([])
  })
})

describe('citation search', () => {
  test('searches only citation edges by viewpoint and both authors', () => {
    const a = node('a1', { authorUuid: 'a', expressionTitle: '控制火候', expressionMarkdown: '我在意火候' })
    const b = node('a2', { authorUuid: 'b', mergedParentUuids: ['a1'], citations: [{ sourceUuid: 'a1', sourceVersion: 1, sourceExpressionVersionUuid: 'e1', stance: 'doubt', opinion: '顺序不是关键', snapshot: '我在意火候', createdAt: '2026-10-02T12:00:00+08:00' }] })
    const c = node('a3', { authorUuid: 'a', parentUuid: 'a2' })
    const refs = getActionReferences([a, b, c])
    const users = [{ uuid: 'a', name: '乔' }, { uuid: 'b', name: '喵' }]
    expect(searchCitationReferences(refs, users, '顺序').map((reference) => reference.uuid)).toEqual([`a1:a2`])
    expect(searchCitationReferences(refs, users, '喵')).toHaveLength(1)
    expect(searchCitationReferences(refs, users, '接续')).toHaveLength(0)
  })
})
