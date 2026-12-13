import { describe, expect, test } from 'bun:test'
import {
  EXPRESSION_MARKDOWN_LIMIT,
  EXPRESSION_TITLE_LIMIT,
} from '../../../entities/expression/model/limits.ts'
import { getExpressionPublishBlockers } from './publishReadiness.ts'

describe('getExpressionPublishBlockers', () => {
  test('returns all unmet publish preconditions simultaneously instead of stopping at the first blocker', () => {
    const blockers = getExpressionPublishBlockers({
      isRevising: false,
      hasGeneration: false,
      draftMarkdown: '',
      draftTitleLength: EXPRESSION_TITLE_LIMIT + 1,
      draftMarkdownLength: 100,
      unfilledCitationCount: 2,
      selectedProblemTitle: '如何稳定炒出浓郁番茄底',
      problemRuleStatus: 'pending',
    })

    expect(blockers.map((item) => item.key)).toEqual(['draft', 'length', 'citations', 'problem'])
    expect(blockers[0]?.label).toBe('尚未生成观点正文')
    expect(blockers[2]?.label).toBe('还有 2 条引用待补全态度与理由')
    expect(blockers[2]?.secondaryTab).toBe('relations')
    expect(blockers[3]?.detail).toContain('如何稳定炒出浓郁番茄底')
  })

  test('distinguishes revising mode empty draft and failed problem rule feedback', () => {
    const blockers = getExpressionPublishBlockers({
      isRevising: true,
      hasGeneration: false,
      draftMarkdown: '原有已发布正文',
      draftTitleLength: 12,
      draftMarkdownLength: EXPRESSION_MARKDOWN_LIMIT + 5,
      unfilledCitationCount: 0,
      selectedProblemTitle: '如何稳定炒出浓郁番茄底',
      problemRuleStatus: 'failed',
      problemRuleFeedback: '缺少具体火候对比记录。',
    })

    expect(blockers.map((item) => item.key)).toEqual(['draft', 'length', 'problem'])
    expect(blockers[0]?.label).toBe('尚未生成新一版草稿')
    expect(blockers[2]?.label).toBe('未满足所选问题规则')
    expect(blockers[2]?.detail).toBe('缺少具体火候对比记录。')
  })

  test('returns empty list when draft is generated within limits, citations are filled, and problem rule passes', () => {
    const blockers = getExpressionPublishBlockers({
      isRevising: false,
      hasGeneration: true,
      draftMarkdown: '实测中小火熬 6 分钟最稳。',
      draftTitleLength: 16,
      draftMarkdownLength: 12,
      unfilledCitationCount: 0,
      selectedProblemTitle: '如何稳定炒出浓郁番茄底',
      problemRuleStatus: 'passed',
    })

    expect(blockers).toEqual([])
  })
})
