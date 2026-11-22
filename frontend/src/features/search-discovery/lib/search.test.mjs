import { describe, expect, test } from 'bun:test'
import { getPublishedExpressions } from '../../../entities/action/lib/published.ts'
import { getActionReferences } from '../../../entities/action/lib/references.ts'
import { getSatisfiedAgreementResponses } from '../../../entities/action/lib/agreement-responses.ts'
import { searchDiscoveryAgreements, searchDiscoveryExpressions } from './search.ts'

const base = { graphUuid: 'cooking', images: [], conversation: [], createdAt: '2026-10-21T12:00:00+08:00' }
const actions = [
  { ...base, uuid: 'first', id: 'first', number: 1, authorUuid: 'lin', title: '开火', markdown: '切了番茄', expressionMarkdown: '分开加热更好吃', agreementMarkdown: '记录用时 ![过程](https://example.com/secret-image.jpg)' },
  { ...base, uuid: 'middle', id: 'middle', number: 2, authorUuid: 'qiao', title: '第二顿', markdown: '鸡蛋先盛出', parentUuid: 'first', referenceAgreements: [{ sourceUuid: 'first', complies: true }] },
  { ...base, uuid: 'last', id: 'last', number: 3, authorUuid: 'robin', title: '第三顿', markdown: '加入了葱花', parentUuid: 'middle', referenceAgreements: [{ sourceUuid: 'middle', complies: true }] },
  { ...base, uuid: 'clear', id: 'clear', number: 4, authorUuid: 'qiao', title: '清空', markdown: '实际尝试', parentUuid: 'first', expressionMarkdown: '', referenceAgreements: [{ sourceUuid: 'first', complies: false }] },
]
const users = [{ uuid: 'lin', id: 'lin', name: '林岚' }, { uuid: 'qiao', id: 'qiao', name: '乔' }, { uuid: 'robin', id: 'robin', name: 'Robin' }]
const ids = (items) => items.map((item) => item.uuid)

describe('discovery keyword filters', () => {
  test('searches current effective expressions, including inherited authors, excluding cleared and superseded documents', () => {
    const candidates = getPublishedExpressions(actions)
    expect(ids(searchDiscoveryExpressions(candidates, actions, users, ' 分开加热 '))).toEqual(['last', 'middle', 'first'])
    expect(ids(searchDiscoveryExpressions(candidates, actions, users, '林岚'))).toEqual(['last', 'middle', 'first'])
    expect(searchDiscoveryExpressions(candidates, actions, users, '实际尝试')).toEqual([])
    expect(searchDiscoveryExpressions(candidates, actions, users, '   ')).toBe(candidates)
  })

  test('expression search uses literal case-insensitive names without searching background action bodies', () => {
    const candidates = getPublishedExpressions(actions)
    expect(searchDiscoveryExpressions(candidates, actions, users, '葱花')).toEqual([])
    expect(ids(searchDiscoveryExpressions(candidates, actions, users, 'roBIN'))).toEqual(['last'])
    expect(searchDiscoveryExpressions(candidates, actions, users, '[.*]')).toEqual([])
  })

  test('agreement search finds the original author through inheritance without searching image addresses', () => {
    const candidates = getSatisfiedAgreementResponses(getActionReferences(actions))
    expect(ids(searchDiscoveryAgreements(candidates, users, '林岚'))).toEqual(['middle:last', 'first:middle'])
    expect(ids(searchDiscoveryAgreements(candidates, users, '第三顿'))).toEqual(['middle:last'])
    expect(searchDiscoveryAgreements(candidates, users, 'secret-image')).toEqual([])
    expect(searchDiscoveryAgreements(candidates, users, '不存在')).toEqual([])
  })

})
