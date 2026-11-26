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

const at = (day) => `2026-01-${String(day).padStart(2, '0')}T00:00:00+08:00`

describe('branch brief', () => {
  test('1. 单链混合作者：本人/他人行动分开，并选最近终点', () => {
    const nodes = [
      node('1', { expressionMarkdown: 'E1', agreementMarkdown: 'G1' }),
      node('2', {
        authorUuid: 'b',
        parentUuid: '1',
        expressionMarkdown: 'E2',
        agreementMarkdown: 'G2',
        referenceAgreements: [{ sourceUuid: '1', complies: true }],
      }),
      node('3', {
        parentUuid: '2',
        expressionMarkdown: 'E3',
        referenceAgreements: [{ sourceUuid: '2', complies: true }],
      }),
    ]
    const brief = buildBranchBrief(nodes)
    expect(brief.target.number).toBe(3)
    expect(brief.resolution.matchedBy).toBe('recent')
    expect(brief.mine.map((item) => item.number)).toEqual([1, 3])
    expect(brief.others.map((item) => item.number)).toEqual([2])
    expect(brief.references[0]).toMatchObject({ sourceNumber: 2, status: 'satisfied' })
  })

  test('2. 多个终点：按 createdAt 选最近，已引用节点不算可处理终点', () => {
    const nodes = [
      node('1', { createdAt: at(1) }),
      node('2', { parentUuid: '1', createdAt: at(2) }),
      node('3', { authorUuid: 'b', parentUuid: '1', createdAt: at(3) }),
    ]
    const latest = buildBranchBrief(nodes)
    expect(latest.target.number).toBe(3)
    expect(latest.recentTips.map((item) => item.number)).toEqual([3, 2])

    nodes[1].createdAt = at(4)
    const changed = buildBranchBrief(nodes)
    expect(changed.target.number).toBe(2)
    expect(changed.recentTips.map((item) => item.number)).toEqual([2, 3])
  })

  test('3. 合入多分支：每条引用独立判定，且所有行动进入范围', () => {
    const nodes = [
      node('1', { authorUuid: 'a', expressionMarkdown: 'E1', agreementMarkdown: 'G1' }),
      node('2', { authorUuid: 'b', expressionMarkdown: 'E2', agreementMarkdown: 'G2' }),
      node('3', {
        authorUuid: 'c',
        parentUuid: '1',
        mergedParentUuids: ['2'],
        referenceAgreements: [
          { sourceUuid: '1', complies: true },
          { sourceUuid: '2', complies: false, exceptionReason: '没有说明具体调整' },
        ],
      }),
    ]
    const brief = buildBranchBrief(nodes, '#3', 'c')
    expect(brief.scope.map((item) => item.number)).toEqual([1, 2, 3])
    expect(brief.mine.map((item) => item.number)).toEqual([3])
    expect(brief.others.map((item) => item.number)).toEqual([1, 2])
    expect(brief.references.map((item) => [item.sourceNumber, item.kind, item.status])).toEqual([
      [1, 'primary', 'satisfied'],
      [2, 'merged', 'exception'],
    ])
  })

  test('4. 无约定自动通过；有约定但没有证明则失败', () => {
    const nodes = [
      node('1', { authorUuid: 'a', agreementMarkdown: 'G1' }),
      node('2', { authorUuid: 'b', agreementMarkdown: '' }),
      node('3', {
        authorUuid: 'c',
        parentUuid: '1',
        mergedParentUuids: ['2'],
      }),
    ]
    const brief = buildBranchBrief(nodes, '#3', 'c')
    expect(brief.references.map((item) => [item.sourceNumber, item.status, item.reason])).toEqual([
      [1, 'exception', '未能证明满足约定'],
      [2, 'unrestricted', undefined],
    ])
  })

  test('5. 表达和约定跨作者继承，来源不能记到当前节点上', () => {
    const nodes = [
      node('1', { authorUuid: 'a', expressionMarkdown: 'E1', agreementMarkdown: 'G1' }),
      node('2', {
        authorUuid: 'b',
        parentUuid: '1',
        expressionMarkdown: 'E1',
        expressionSourceNodeUuid: '1',
        agreementMarkdown: 'G1',
      }),
      node('3', {
        authorUuid: 'a',
        parentUuid: '2',
        expressionMarkdown: 'E3',
        expressionSourceNodeUuid: '3',
      }),
    ]
    const brief = buildBranchBrief(nodes, '#3', 'a')
    expect(brief.expressions.map((item) => [item.source.number, item.usedBy.map((used) => used.number)])).toEqual([
      [1, [1, 2]],
      [3, [3]],
    ])
    expect(brief.agreements.map((item) => [item.source.number, item.markdown, item.usedBy.map((used) => used.number)])).toEqual([
      [1, 'G1', [1, 2]],
    ])
  })

  test('6. 主动清空约定会阻断继承，后面的引用按无约定通过', () => {
    const nodes = [
      node('1', { authorUuid: 'a', agreementMarkdown: 'G1' }),
      node('2', { authorUuid: 'b', parentUuid: '1', agreementMarkdown: '' }),
      node('3', { authorUuid: 'a', parentUuid: '2', agreementMarkdown: '' }),
    ]
    const brief = buildBranchBrief(nodes, '#3', 'a')
    expect(brief.target.agreement).toBe('')
    expect(brief.agreements.map((item) => [item.source.number, item.markdown, item.usedBy.map((used) => used.number)])).toEqual([
      [1, 'G1', [1]],
    ])
    expect(brief.references[0]).toMatchObject({ sourceNumber: 2, status: 'unrestricted' })
  })

  test('7. 节点定位：编号、UUID、前缀、不存在和前缀歧义', () => {
    const one = 'aaaaaaaa-1111-4111-8111-111111111111'
    const two = 'bbbbbbbb-2222-4222-8222-222222222222'
    const nodes = [
      node(one, { number: 1, authorUuid: 'a', objectiveMarkdown: '第一条行动' }),
      node(two, { number: 2, authorUuid: 'b', parentUuid: one, objectiveMarkdown: '第二条行动' }),
    ]
    expect(buildBranchBrief(nodes, '#2').target).toMatchObject({ number: 2, objective: '第二条行动' })
    expect(buildBranchBrief(nodes, '2').resolution.matchedBy).toBe('number')
    expect(buildBranchBrief(nodes, one).resolution.matchedBy).toBe('uuid')
    expect(buildBranchBrief(nodes, 'aaaaaaaa').resolution.matchedBy).toBe('uuid-prefix')
    expect(() => buildBranchBrief(nodes, '#99')).toThrow('节点不存在')
    expect(() => buildBranchBrief(nodes, 'ffffffff')).toThrow('节点不存在')
    const ambiguous = [...nodes, node('aaaaaaaa-3333-4333-8333-333333333333', { number: 3 })]
    expect(() => buildBranchBrief(ambiguous, 'aaaaaaaa')).toThrow('前缀命中 2 个')
  })

  test('8. 大图无关分支不能进入当前分支范围', () => {
    const nodes = [
      node('1'),
      node('2', { parentUuid: '1' }),
      node('3', { parentUuid: '2' }),
      node('10'),
      node('11', { parentUuid: '10' }),
      node('12', { parentUuid: '11' }),
    ]
    const brief = buildBranchBrief(nodes, '#3')
    expect(brief.scope.map((item) => item.number)).toEqual([1, 2, 3])
    expect(brief.scope.some((item) => [10, 11, 12].includes(item.number))).toBe(false)
  })

  test('9. 指定中间节点时只看它的历史，不包含它的后续', () => {
    const nodes = [
      node('1'),
      node('2', { parentUuid: '1' }),
      node('3', { parentUuid: '2' }),
    ]
    const brief = buildBranchBrief(nodes, '#2')
    expect(brief.target.number).toBe(2)
    expect(brief.scope.map((item) => item.number)).toEqual([1, 2])
    expect(brief.scope.map((item) => item.number)).not.toContain(3)
  })
})
