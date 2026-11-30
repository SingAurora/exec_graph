import { describe, expect, test } from 'bun:test'
import { getActionReferences, getActionSourceCitations } from './references.ts'

function node(uuid, extra = {}) {
  return { uuid, graphUuid: 'graph', number: Number(uuid.at(-1)) || 1, authorUuid: 'author-' + uuid, title: uuid, markdown: 'action ' + uuid, objectiveMarkdown: 'action ' + uuid, images: [], conversation: [], createdAt: '2026-10-01T12:00:00+08:00', ...extra }
}

describe('action citations', () => {
  test('defaults a parent reference to adopt and snapshots the source action', () => {
    const source = node('a1')
    const target = node('a2', { parentUuid: 'a1' })
    const [reference] = getActionReferences([source, target])
    expect(reference.stance).toBe('adopt')
    expect(reference.reason).toBeUndefined()
    expect(reference.snapshot).toBe('action a1')
    expect(reference.incorporated).toBe(false)
  })

  test('keeps explicit doubt or reject with reason and frozen snapshot', () => {
    const source = node('a1')
    const target = node('a2', { parentUuid: 'a1', citations: [{ sourceUuid: 'a1', sourceVersion: 2, stance: 'reject', reason: '证据不足', snapshot: '当时看到的旧版行动', createdAt: '2026-10-02T12:00:00+08:00' }] })
    const [reference] = getActionReferences([source, target])
    expect(reference.stance).toBe('reject')
    expect(reference.reason).toBe('证据不足')
    expect(reference.snapshot).toBe('当时看到的旧版行动')
  })

  test('returns only citations attached to the requested paper', () => {
    const source = node('a1')
    const target = node('a2', { parentUuid: 'a1', citations: [{ sourceUuid: 'a1', sourceVersion: 1, stance: 'doubt', reason: '样本太小', snapshot: 'action a1', createdAt: '2026-10-02T12:00:00+08:00' }] })
    const citations = getActionSourceCitations([source, target], 'a2')
    expect(citations).toHaveLength(1)
    expect(citations[0].source.uuid).toBe('a1')
    expect(citations[0].stance).toBe('doubt')
    expect(citations[0].incorporated).toBe(false)
  })

  test('ignores citations to actions outside the same graph', () => {
    const source = node('a1', { graphUuid: 'other' })
    const target = node('a2', { parentUuid: 'a1' })
    expect(getActionReferences([source, target])).toEqual([])
  })
})
