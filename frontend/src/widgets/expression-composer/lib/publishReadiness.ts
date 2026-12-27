import {
  EXPRESSION_MARKDOWN_LIMIT,
  EXPRESSION_TITLE_LIMIT,
} from '../../../entities/expression/model/limits'
import type { ProblemRuleStatus } from '../ui/ExpressionComposerChatTab'

export type PublishBlockerKey = 'draft' | 'relations-stale' | 'length' | 'citations' | 'problem'
export type ComposerBlockerTargetTab = 'chat' | 'relations'

export type PublishBlocker = {
  key: PublishBlockerKey
  label: string
  detail: string
  targetTab: ComposerBlockerTargetTab
  actionLabel: string
  secondaryTab?: ComposerBlockerTargetTab
  secondaryLabel?: string
}

export type PublishReadinessInput = {
  isRevising: boolean
  hasGeneration: boolean
  draftMarkdown: string
  draftTitleLength: number
  draftMarkdownLength: number
  unfilledCitationCount: number
  relationsStale?: boolean
  selectedProblemTitle?: string
  problemRuleStatus: ProblemRuleStatus
  problemRuleFeedback?: string
}

/** 生成当前已选关联（问题 + 行动 + 引用）的稳定指纹，用于检测生成草稿后是否修改了关联内容。 */
export function buildRelationsSnapshotKey(
  problemUuid: string | null | undefined,
  actionUuids: readonly string[],
  citationUuids: readonly string[],
): string {
  const problem = (problemUuid ?? '').trim()
  const actions = [...new Set(actionUuids)].sort().join(',')
  const citations = [...new Set(citationUuids)].sort().join(',')
  return `${problem}|${actions}|${citations}`
}

/** 一次性汇总当前所有未满足的发布前置条件，供 Tab 栏右侧悬浮提示清晰展示。 */
export function getExpressionPublishBlockers(input: PublishReadinessInput): PublishBlocker[] {
  const blockers: PublishBlocker[] = []
  const hasDraft = input.hasGeneration && Boolean(input.draftMarkdown.trim())

  if (!hasDraft) {
    blockers.push(input.isRevising
      ? {
          key: 'draft',
          label: '尚未生成新一版草稿',
          detail: '请先在「AI 对话」中说明修改方向，并要求 AI 为你生成更新后的观点。',
          targetTab: 'chat',
          actionLabel: '去对话',
        }
      : {
          key: 'draft',
          label: '尚未生成观点正文',
          detail: '请先在「AI 对话」中聊清想法，并主动要求 AI 为你生成观点。',
          targetTab: 'chat',
          actionLabel: '去对话',
        })
  } else if (input.relationsStale) {
    blockers.push({
      key: 'relations-stale',
      label: '关联内容已变更，需重新生成观点',
      detail: '你在生成草稿后调整了关联的问题、行动或引用，请在「AI 对话」中让 AI 重新生成一版观点。',
      targetTab: 'chat',
      actionLabel: '去对话',
      secondaryTab: 'relations',
      secondaryLabel: '看关联',
    })
  }

  const titleOver = input.draftTitleLength > EXPRESSION_TITLE_LIMIT
  const markdownOver = input.draftMarkdownLength > EXPRESSION_MARKDOWN_LIMIT
  if (titleOver || markdownOver) {
    const overPart = titleOver && markdownOver
      ? `标题（上限 ${EXPRESSION_TITLE_LIMIT} 字）和正文（上限 ${EXPRESSION_MARKDOWN_LIMIT} 字）`
      : titleOver
        ? `标题（上限 ${EXPRESSION_TITLE_LIMIT} 字）`
        : `正文（上限 ${EXPRESSION_MARKDOWN_LIMIT} 字）`
    blockers.push({
      key: 'length',
      label: '观点字数超出上限',
      detail: `${overPart}已超出限制，请在对话中让 AI 精简。`,
      targetTab: 'chat',
      actionLabel: '去对话',
    })
  }

  if (input.unfilledCitationCount > 0) {
    blockers.push({
      key: 'citations',
      label: `还有 ${input.unfilledCitationCount} 条引用待补全引用说明`,
      detail: '请在对话中说明你为什么引用对方观点，由 AI 自动提炼回填；或在「关联」中移除。',
      targetTab: 'chat',
      actionLabel: '去对话',
      secondaryTab: 'relations',
      secondaryLabel: '看关联',
    })
  }

  if (input.problemRuleStatus === 'pending') {
    blockers.push({
      key: 'problem',
      label: '所选问题尚未完成规则核验',
      detail: input.selectedProblemTitle
        ? `需在对话中完成对问题「${input.selectedProblemTitle}」的规则核验。`
        : '需在对话中完成所选问题的规则核验。',
      targetTab: 'chat',
      actionLabel: '去对话',
    })
  } else if (input.problemRuleStatus === 'failed') {
    blockers.push({
      key: 'problem',
      label: '未满足所选问题规则',
      detail: input.problemRuleFeedback?.trim() || '请对照问题规则在对话中补充对应依据与说明。',
      targetTab: 'chat',
      actionLabel: '去对话',
    })
  }

  return blockers
}
