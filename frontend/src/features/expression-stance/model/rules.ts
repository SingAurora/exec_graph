import type { CitationStance } from '../../../entities/action/model/types'

/** 表达下方轻表态附带说明的 Unicode 码点上限。 */
export const EXPRESSION_STANCE_OPINION_LIMIT = 256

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
