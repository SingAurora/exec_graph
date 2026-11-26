import { describe, expect, test } from 'bun:test'
import { buildBranchBrief } from './branch-brief.ts'

const node = (uuid, extra = {}) => ({
  uuid,
  graphUuid: 'graph',
  number: Number(uuid.replace(/\D/g, '')) || 1,
  authorUuid: 'a',
  title: `行动 ${uuid}`,
  objectiveMarkdown: `正文 ${uuid}`,
  expressionMarkdown: '',
  agreementMarkdown: '',
  ...extra,
})

describe('branch brief', () => {
  test('keeps my actions, other authors and document origins separate', () => {
    const nodes = [
      node('1', { expressionMarkdown: 'E1', agreementMarkdown: 'G1' }),
      node('2', {
        authorUuid: 'b',
        parentUuid: '1',
        expressionMarkdown: 'E1',
        expressionSourceNodeUuid: '1',
        agreementMarkdown: 'G1',
        referenceAgreements: [{ sourceUuid: '1', complies: true }],
      }),
      node('3', { parentUuid: '2', expressionMarkdown: 'E2', referenceAgreements: [{ sourceUuid: '2', complies: true }] }),
    ]
    const brief = buildBranchBrief(nodes, '3', 'a')
    expect(brief.mine.map((item) => item.number)).toEqual([1, 3])
    expect(brief.others.map((item) => item.number)).toEqual([2])
    expect(brief.expressions.map((item) => [item.source.number, item.markdown])).toEqual([[1, 'E1'], [3, 'E2']])
    expect(brief.agreements.map((item) => [item.source.number, item.markdown])).toEqual([[1, 'G1']])
    expect(brief.references).toHaveLength(1)
    expect(brief.references[0]).toMatchObject({ sourceNumber: 2, status: 'satisfied' })
    expect(brief.warnings.some((item) => item.includes('他人行动'))).toBe(true)
  })

  test('locates a node by number or UUID and rejects an unknown node', () => {
    const nodes = [node('1'), node('2', { parentUuid: '1' })]
    const byNumber = buildBranchBrief(nodes, '#2')
    expect(byNumber.target.number).toBe(2)
    expect(byNumber.resolution).toMatchObject({ matchedBy: 'number', exists: true })
    const byUuid = buildBranchBrief(nodes, '1')
    expect(byUuid.target.number).toBe(1)
    expect(() => buildBranchBrief(nodes, '#99')).toThrow('节点不存在')
  })

  test('picks the most recent actionable tip when no node is provided', () => {
    const nodes = [
      node('1', { createdAt: '2026-01-01T00:00:00+08:00' }),
      node('2', { parentUuid: '1', createdAt: '2026-01-02T00:00:00+08:00' }),
      node('3', { createdAt: '2026-01-03T00:00:00+08:00' }),
    ]
    const brief = buildBranchBrief(nodes)
    expect(brief.target.number).toBe(3)
    expect(brief.resolution.matchedBy).toBe('recent')
    expect(brief.recentTips.map((item) => item.number)).toEqual([3, 2])
  })

  test('turns a missing proof into failure and a missing agreement into automatic pass', () => {
    const nodes = [
      node('1', { agreementMarkdown: 'G1' }),
      node('2', { parentUuid: '1' }),
      node('3'),
      node('4', { parentUuid: '3' }),
    ]
    const failed = buildBranchBrief(nodes, '2', 'a')
    expect(failed.references[0]).toMatchObject({ status: 'exception', reason: '未能证明满足约定' })
    const passed = buildBranchBrief(nodes, '4', 'a')
    expect(passed.references[0]).toMatchObject({ status: 'unrestricted' })
    expect(passed.references[0].reason).toBeUndefined()
  })
})
