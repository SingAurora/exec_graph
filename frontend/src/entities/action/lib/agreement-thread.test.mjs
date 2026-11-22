import { describe, expect, test } from 'bun:test'
import { getAgreementThread } from './agreement-thread.ts'

const node = (uuid, number, parentUuid) => ({ uuid, number, parentUuid, graphUuid: 'g', authorUuid: 'a', title: '', markdown: '', images: [], createdAt: '2026-11-20' })

describe('agreement reply thread', () => {
  test('lists the whole reply tree from the root and keeps branch order', () => {
    const actions = [
      node('a', 1),
      node('b', 2, 'a'),
      node('c', 3, 'b'),
      node('d', 4, 'a'),
      node('e', 5, 'd'),
    ]
    expect(getAgreementThread(actions, 'c').map((entry) => [entry.node.uuid, entry.depth])).toEqual([
      ['a', 0], ['b', 1], ['c', 2], ['d', 1], ['e', 2],
    ])
  })

  test('returns nothing for unknown targets', () => {
    expect(getAgreementThread([], 'missing')).toEqual([])
  })
})
