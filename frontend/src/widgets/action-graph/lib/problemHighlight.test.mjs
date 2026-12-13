import { describe, expect, test } from 'bun:test'
import { computeProblemHighlightSets } from './problemHighlight.ts'

describe('computeProblemHighlightSets', () => {
  const nodes = new Set(['n1', 'n2', 'n3', 'ref-ext', 'unrelated-a', 'unrelated-b'])
  const edges = [
    { uuid: 'e-evo-1', sourceUuid: 'n1', targetUuid: 'n2' },
    { uuid: 'e-evo-2', sourceUuid: 'n2', targetUuid: 'n3' },
    { uuid: 'e-upstream', sourceUuid: 'ref-ext', targetUuid: 'n1' },
    { uuid: 'e-downstream-out', sourceUuid: 'n3', targetUuid: 'unrelated-a' },
    { uuid: 'e-unrelated', sourceUuid: 'unrelated-a', targetUuid: 'unrelated-b' },
  ]

  test('highlights answer evolution chain, upstream references, and dims unrelated nodes/edges', () => {
    const res = computeProblemHighlightSets(
      {
        problemUuid: 'prob-1',
        title: '如何稳定出沙',
        kind: 'define',
        focusNodeUuid: 'n3',
        answerNodeUuids: ['n1', 'n2', 'n3'],
      },
      nodes,
      edges,
    )

    expect(res.active).toBe(true)
    expect(res.focusId).toBe('n3')
    expect([...res.answerIds]).toEqual(['n1', 'n2', 'n3'])
    expect([...res.upstreamContextIds]).toEqual(['ref-ext'])
    expect([...res.internalEdgeIds]).toEqual(['e-evo-1', 'e-evo-2'])
    expect([...res.contextEdgeIds]).toEqual(['e-upstream'])
    expect([...res.outsideEdgeIds]).toEqual(['e-downstream-out', 'e-unrelated'])
  })

  test('stays inactive when problem has no answers present in the graph', () => {
    const res = computeProblemHighlightSets(
      {
        problemUuid: 'prob-empty',
        title: '尚未有回答的问题',
        kind: 'discuss',
        answerNodeUuids: ['missing-node'],
      },
      nodes,
      edges,
    )

    expect(res.active).toBe(false)
    expect(res.focusId).toBeUndefined()
    expect(res.outsideEdgeIds.size).toBe(0)
  })

  test('falls back focusId to first answer when focusNodeUuid is omitted', () => {
    const res = computeProblemHighlightSets(
      {
        problemUuid: 'prob-2',
        title: '提香技巧交流',
        kind: 'discuss',
        answerNodeUuids: ['n2', 'n1'],
      },
      nodes,
      edges,
    )

    expect(res.active).toBe(true)
    expect(res.focusId).toBe('n2')
  })
})
