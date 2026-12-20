import { describe, expect, test } from 'bun:test'
import { popGraphDetailHistory, pushGraphDetailHistory } from './detail-history.ts'

describe('graph detail history stack', () => {
  test('pushes problem -> expression -> expression chain and pops with preserved scrollTop', () => {
    const s1 = pushGraphDetailHistory([], { kind: 'problem', uuid: 'prob-1' }, { kind: 'expression', uuid: 'expr-1' }, 240)
    expect(s1).toEqual([{ kind: 'problem', uuid: 'prob-1', scrollTop: 240 }])

    const s2 = pushGraphDetailHistory(s1, { kind: 'expression', uuid: 'expr-1' }, { kind: 'expression', uuid: 'expr-2' }, 120)
    expect(s2).toEqual([
      { kind: 'problem', uuid: 'prob-1', scrollTop: 240 },
      { kind: 'expression', uuid: 'expr-1', scrollTop: 120 },
    ])

    const pop1 = popGraphDetailHistory(s2)
    expect(pop1.entry).toEqual({ kind: 'expression', uuid: 'expr-1', scrollTop: 120 })

    const pop2 = popGraphDetailHistory(pop1.rest)
    expect(pop2.entry).toEqual({ kind: 'problem', uuid: 'prob-1', scrollTop: 240 })
    expect(pop2.rest).toEqual([])
  })

  test('collapses loops when navigating back to an entry already in the stack', () => {
    const s1 = pushGraphDetailHistory([], { kind: 'problem', uuid: 'prob-1' }, { kind: 'expression', uuid: 'expr-1' }, 180)
    const s2 = pushGraphDetailHistory(s1, { kind: 'expression', uuid: 'expr-1' }, { kind: 'problem', uuid: 'prob-1' }, 50)
    expect(s2).toEqual([])
  })

  test('resets history when entering detail directly from list', () => {
    const next = pushGraphDetailHistory([{ kind: 'problem', uuid: 'prob-1', scrollTop: 100 }], null, { kind: 'expression', uuid: 'expr-2' }, 0)
    expect(next).toEqual([])
  })
})
