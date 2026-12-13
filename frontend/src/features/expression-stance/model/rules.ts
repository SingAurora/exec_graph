import type { CitationStance } from '../../../entities/action/model/types'
import type { ExpressionStanceList } from '../api/stances'

/** 表达下方轻表态附带说明的 Unicode 码点上限。 */
export const EXPRESSION_STANCE_OPINION_LIMIT = 256

/** 从某条表达的轻表态列表中读取当前用户最近一次表态，用于添加引用时单向预填草稿。 */
export function findUserExpressionStance(
  list: ExpressionStanceList | undefined,
  userUuid?: string,
): { stance: CitationStance; opinion: string } | undefined {
  if (!list || !userUuid) return undefined
  const mine = list.items.find((item) => item.userUuid === userUuid)
  return mine ? { stance: mine.stance, opinion: mine.opinion } : undefined
}

/** 仅在草稿引用尚未被用户手动编辑时回填已有轻表态，避免异步返回覆盖当前输入。 */
export function applyStancePrefill<T extends { sourceUuid: string; stance?: CitationStance; opinion: string; touched?: boolean }>(
  citations: T[],
  sourceUuid: string,
  prefill?: { stance: CitationStance; opinion: string },
): T[] {
  if (!prefill) return citations
  let changed = false
  const next = citations.map((citation) => {
    if (citation.sourceUuid !== sourceUuid || citation.touched) return citation
    changed = true
    return { ...citation, stance: prefill.stance, opinion: prefill.opinion }
  })
  return changed ? next : citations
}

/** 判断轻表态是否允许提交：认可、质疑、反对均必须填写理由，且不能超过字数上限或与上次一致。 */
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
  if (count === 0 || count > EXPRESSION_STANCE_OPINION_LIMIT) return false
  if (previous && previous.stance === stance && previous.opinion.trim() === trimmed) return false
  return true
}
