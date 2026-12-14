import { SELF_CITATION_FIXED_OPINION } from '../../../entities/expression/model/limits'
import type {
  ExpressionCitationStance,
  ExpressionDraftCitationItemView,
} from '../../../entities/expression/model/types'
import { getMarkdownSummary } from '../../../shared/lib/markdownSummary'
import type { SelectedCitationItem } from '../ui/ExpressionCitationPickerDialog'

/** 写观点云端草稿协议版本；破坏性字段结构调整时递增此版本号以自动清空旧草稿。 */
export const EXPRESSION_DRAFT_SCHEMA_VERSION = 1

export type ExpressionCloudDraftCitation = {
  sourceExpressionUuid: string
  stance?: ExpressionCitationStance
  opinion?: string
}

export type ExpressionCloudDraftPayload = {
  schemaVersion: typeof EXPRESSION_DRAFT_SCHEMA_VERSION
  problemUuid?: string
  actionUuids: string[]
  citations: ExpressionCloudDraftCitation[]
  conversationUuid?: string
  generationUuid?: string
  generatedProblemUuid?: string
  generatedRelationsKey?: string
  chatInput: string
}

function isValidStance(value: unknown): value is ExpressionCitationStance {
  return value === 'adopt' || value === 'doubt' || value === 'reject'
}

/** 严格校验云端草稿的 schemaVersion 与字段形态；版本或形态不匹配时返回 false 以触发自动清理。 */
export function isExpressionCloudDraftPayload(value: unknown): value is ExpressionCloudDraftPayload {
  if (!value || typeof value !== 'object') return false
  const v = value as Record<string, unknown>
  if (v.schemaVersion !== EXPRESSION_DRAFT_SCHEMA_VERSION) return false
  if (v.problemUuid !== undefined && typeof v.problemUuid !== 'string') return false
  if (v.conversationUuid !== undefined && typeof v.conversationUuid !== 'string') return false
  if (v.generationUuid !== undefined && typeof v.generationUuid !== 'string') return false
  if (v.generatedProblemUuid !== undefined && typeof v.generatedProblemUuid !== 'string') return false
  if (v.generatedRelationsKey !== undefined && typeof v.generatedRelationsKey !== 'string') return false
  if (typeof v.chatInput !== 'string') return false
  if (!Array.isArray(v.actionUuids) || !v.actionUuids.every((id) => typeof id === 'string')) return false
  if (!Array.isArray(v.citations)) return false
  for (const item of v.citations) {
    if (!item || typeof item !== 'object') return false
    const c = item as Record<string, unknown>
    if (typeof c.sourceExpressionUuid !== 'string' || !c.sourceExpressionUuid) return false
    if (c.stance !== undefined && !isValidStance(c.stance)) return false
    if (c.opinion !== undefined && typeof c.opinion !== 'string') return false
  }
  return true
}

/** 序列化草稿用于变更比对（稳定键序）。 */
export function serializeExpressionDraftPayload(payload: ExpressionCloudDraftPayload): string {
  return JSON.stringify({
    v: payload.schemaVersion,
    p: payload.problemUuid ?? '',
    a: payload.actionUuids,
    c: payload.citations.map((item) => ({
      id: item.sourceExpressionUuid,
      s: item.stance ?? '',
      o: item.opinion ?? '',
    })),
    cv: payload.conversationUuid ?? '',
    g: payload.generationUuid ?? '',
    gp: payload.generatedProblemUuid ?? '',
    gr: payload.generatedRelationsKey ?? '',
    i: payload.chatInput,
  })
}

/** 判断当前草稿相对于干净初始基线是否存在值得保存的未发布改动。 */
export function hasExpressionDraftContent(
  current: ExpressionCloudDraftPayload,
  baseline: ExpressionCloudDraftPayload,
): boolean {
  return serializeExpressionDraftPayload(current) !== serializeExpressionDraftPayload(baseline)
}

/** 将草稿里暂存的引用立场/理由与后端实时返回的未删除观点合并，并统计已被删除的失效条数。 */
export function mergeResolvedDraftCitations(
  savedCitations: readonly ExpressionCloudDraftCitation[],
  resolvedItems: readonly ExpressionDraftCitationItemView[],
  currentUserUuid: string,
): { items: SelectedCitationItem[]; droppedCount: number } {
  const byID = new Map(resolvedItems.map((item) => [item.uuid, item]))
  const items: SelectedCitationItem[] = []
  let droppedCount = 0

  for (const saved of savedCitations) {
    const live = byID.get(saved.sourceExpressionUuid)
    if (!live) {
      droppedCount += 1
      continue
    }
    const isSelf = Boolean(currentUserUuid && live.authorUuid === currentUserUuid)
    const summary = getMarkdownSummary(live.markdown)
    items.push({
      sourceExpressionUuid: live.uuid,
      stance: isSelf ? 'adopt' : saved.stance,
      opinion: isSelf ? SELF_CITATION_FIXED_OPINION : (saved.opinion ?? ''),
      sourceTitle: live.title || summary.slice(0, 32) || '观点',
      sourceSummary: summary,
      sourceMarkdown: live.markdown,
      sourceAuthorName: live.authorName || live.authorUuid,
      sourceGraphUuid: live.graphUuid,
      sourceGraphTitle: live.graphTitle,
      isSelf,
    })
  }

  return { items, droppedCount }
}
