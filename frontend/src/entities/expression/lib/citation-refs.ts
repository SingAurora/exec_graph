import type { InlineCitationRef } from '../../../shared/lib/inline-citations'
import { getMarkdownSummary } from '../../../shared/lib/markdownSummary'
import type { EvidenceActionView, ExpressionCitationView } from '../model/types'

/** 生成观点详情或草稿中 X1/Y1 角标对应的 DOM 锚点 ID。 */
export function buildExpressionRefId(refPrefix: string, code: string): string {
  return `${refPrefix}-${code}`
}

/** 按提交顺序为观点的行动依据（X1…）与引用观点（Y1…）构建行内角标索引表。 */
export function buildExpressionCitationRefs(
  evidenceActions: Pick<EvidenceActionView, 'uuid' | 'title' | 'markdown'>[],
  citations: Pick<ExpressionCitationView, 'sourceTitle' | 'sourceAuthor' | 'stance' | 'opinion'>[],
  refPrefix: string,
): Record<string, InlineCitationRef> {
  const map: Record<string, InlineCitationRef> = {}

  evidenceActions.forEach((act, index) => {
    const code = `X${index + 1}`
    map[code] = {
      code,
      kind: 'action',
      title: act.title?.trim() || '个人行动记录',
      summary: getMarkdownSummary(act.markdown) || undefined,
      targetId: buildExpressionRefId(refPrefix, code),
    }
  })

  citations.forEach((cite, index) => {
    const code = `Y${index + 1}`
    map[code] = {
      code,
      kind: 'citation',
      title: cite.sourceTitle?.trim() || '被引用的观点',
      authorName: cite.sourceAuthor?.name?.trim() || undefined,
      stance: cite.stance,
      summary: cite.opinion?.trim() || undefined,
      targetId: buildExpressionRefId(refPrefix, code),
    }
  })

  return map
}
