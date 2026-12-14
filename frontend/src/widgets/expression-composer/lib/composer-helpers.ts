import {
  EXPRESSION_MAX_CITATIONS,
  EXPRESSION_MAX_EVIDENCE_ACTIONS,
  SELF_CITATION_FIXED_OPINION,
} from '../../../entities/expression/model/limits'
import type {
  CitationInput,
  EvidenceActionView,
  ExpressionCitationView,
  ExpressionGenerateStreamEvent,
  SuggestedCitationView,
} from '../../../entities/expression/model/types'
import { getMarkdownSummary } from '../../../shared/lib/markdownSummary'
import type { ComposerLiveProgress } from '../ui/ComposerAssistantEnhancements'
import type { SelectedCitationItem } from '../ui/ExpressionCitationPickerDialog'

/** 将详情接口返回的引用条目映射为工作台已选引用结构（本人观点锁定认可与固定理由）。 */
export function toSelectedCitation(c: ExpressionCitationView, currentUserUuid: string): SelectedCitationItem {
  const isSelf = Boolean(currentUserUuid && c.sourceAuthor?.uuid === currentUserUuid)
  return {
    sourceExpressionUuid: c.sourceExpressionUuid,
    stance: isSelf ? 'adopt' : c.stance,
    opinion: isSelf ? SELF_CITATION_FIXED_OPINION : c.opinion,
    sourceTitle: c.sourceTitle || '观点',
    sourceSummary: c.sourceMarkdownExcerpt ?? '',
    sourceMarkdown: c.sourceMarkdownExcerpt ?? '',
    sourceAuthorName: c.sourceAuthor?.name ?? '',
    sourceGraphUuid: c.sourceGraphUuid || c.graphUuid,
    sourceGraphTitle: c.sourceGraphTitle || c.graphTitle,
    isSelf,
  }
}

/** 归约写观点 AI 实时 SSE 事件流为工作台实时进度条状态。 */
export function applyGenerateStreamEvent(
  curr: ComposerLiveProgress | null,
  event: ExpressionGenerateStreamEvent,
): ComposerLiveProgress | null {
  if (event.type === 'status') {
    return { status: event.label, steps: curr?.steps ?? [] }
  }
  if (event.type === 'tool_start') {
    return {
      status: `正在${event.label}…`,
      steps: [...(curr?.steps ?? []), { tool: event.tool, label: event.label, done: false }],
    }
  }
  if (event.type === 'tool_done') {
    const steps = [...(curr?.steps ?? [])]
    let updated = false
    for (let i = steps.length - 1; i >= 0; i--) {
      if (!steps[i].done && steps[i].tool === event.tool) {
        steps[i] = { ...steps[i], label: event.label, summary: event.summary, done: true }
        updated = true
        break
      }
    }
    if (!updated) {
      steps.push({ tool: event.tool, label: event.label, summary: event.summary, done: true })
    }
    return { status: curr?.status ?? '正在整理资料…', steps }
  }
  return curr
}

/** 将 AI 回填的引用态度与理由合并回工作台已选引用清单（本人引用始终保持固定态度与理由）。 */
export function mergeAIGeneratedCitations(
  curr: readonly SelectedCitationItem[],
  aiCitations: readonly CitationInput[],
): SelectedCitationItem[] {
  const aiCiteMap = new Map(aiCitations.map((c) => [c.sourceExpressionUuid, c]))
  return curr.map((item) => {
    if (item.isSelf) {
      return { ...item, stance: 'adopt', opinion: SELF_CITATION_FIXED_OPINION }
    }
    const filled = aiCiteMap.get(item.sourceExpressionUuid)
    if (!filled) return item
    return { ...item, stance: filled.stance ?? item.stance, opinion: filled.opinion ?? item.opinion }
  })
}

/** 一键采纳 AI 推荐的行动依据（去重并遵守 10 条上限）。 */
export function appendAdoptedAction(
  curr: readonly EvidenceActionView[],
  action: EvidenceActionView,
): { next: EvidenceActionView[]; added: boolean } {
  if (curr.some((item) => item.uuid === action.uuid) || curr.length >= EXPRESSION_MAX_EVIDENCE_ACTIONS) {
    return { next: [...curr], added: false }
  }
  return { next: [...curr, action], added: true }
}

/** 一键采纳 AI 推荐的引用观点（去重、遵守 10 条上限，并区分本人/他人引用默认态度）。 */
export function appendAdoptedCitation(
  curr: readonly SelectedCitationItem[],
  cite: SuggestedCitationView,
): { next: SelectedCitationItem[]; added: boolean } {
  if (curr.some((item) => item.sourceExpressionUuid === cite.uuid) || curr.length >= EXPRESSION_MAX_CITATIONS) {
    return { next: [...curr], added: false }
  }
  const summary = getMarkdownSummary(cite.markdown)
  return {
    added: true,
    next: [
      ...curr,
      {
        sourceExpressionUuid: cite.uuid,
        stance: cite.isSelf ? 'adopt' : undefined,
        opinion: cite.isSelf ? SELF_CITATION_FIXED_OPINION : '',
        sourceTitle: cite.title || summary.slice(0, 32) || '观点',
        sourceSummary: summary,
        sourceMarkdown: cite.markdown,
        sourceAuthorName: cite.authorName || cite.authorUuid,
        sourceGraphUuid: cite.graphUuid,
        sourceGraphTitle: cite.graphTitle,
        isSelf: cite.isSelf,
      },
    ],
  }
}
