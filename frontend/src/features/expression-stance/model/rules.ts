import type { ActionNode, CitationStance } from '../../../entities/action/model/types'

/** 表达下方轻表态附带说明的 Unicode 码点上限。 */
export const EXPRESSION_STANCE_OPINION_LIMIT = 256

/** 检查当前用户在同图内自己撰写的非空表达是否仍引用了目标表达；引用期间禁止撤回表态。 */
export function hasUserExpressionCitation(actions: ActionNode[], targetNodeUuid: string, userUuid?: string): boolean {
  if (!userUuid) return false
  return actions.some((item) => (
    item.authorUuid === userUuid
    && Boolean(item.expressionMarkdown?.trim())
    && Boolean(item.citations?.some((citation) => citation.sourceUuid === targetNodeUuid))
  ))
}

/** 判断轻表态是否允许提交：认可、质疑、反对的说明均选填，不能超过字数上限或与上次一致。 */
export function canSubmitExpressionStance({
  stance,
  opinion,
  previous,
}: {
  stance: CitationStance
  opinion: string
  previous?: { stance: CitationStance; opinion: string }
}): boolean {
  const trimmed = opinion.trim()
  const count = [...trimmed].length
  if (count > EXPRESSION_STANCE_OPINION_LIMIT) return false
  if (previous && previous.stance === stance && previous.opinion.trim() === trimmed) return false
  return true
}
