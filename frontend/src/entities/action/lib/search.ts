import { getActionExpression } from './expressions'
import type { ActionNode, CitationStance } from '../model/types'
import type { ActionReference } from './references'
import { getMarkdownSummary } from '../../../shared/lib/markdownSummary'
import { rankSearchFields } from '../../../shared/lib/search'

/** 按表达标题与表达正文过滤并排序（不含用户昵称与行动记录），标题命中优先，同级保留发布顺序。 */
export function searchExpressions(candidates: ActionNode[], actions: ActionNode[], query: string): ActionNode[] {
  if (!query.trim()) return candidates
  const ranked: Array<{ node: ActionNode; rank: number; order: number }> = []
  for (const [order, node] of candidates.entries()) {
    const context = actions.filter((action) => action.graphUuid === node.graphUuid)
    const expression = getActionExpression(context, node.uuid)
    const title = expression.sourceNode?.expressionTitle ?? node.expressionTitle ?? ''
    const body = getMarkdownSummary(expression.markdown)
    const rank = rankSearchFields([title], [body], query)
    if (rank !== -1) ranked.push({ node, rank, order })
  }
  return ranked.sort((a, b) => a.rank - b.rank || a.order - b.order).map(({ node }) => node)
}

function matchNodeCodeOrNumber(node: ActionNode, query: string): boolean {
  const normalized = query.trim().replace(/^#+/, '').toLocaleLowerCase()
  if (!normalized) return false
  if (node.code && node.code.toLocaleLowerCase() === normalized) return true
  return String(node.number) === normalized
}

/** 按节点编号与客观行动正文搜索（不含用户昵称与表达），精确编号命中优先，同级保留原顺序。 */
export function searchActions(candidates: ActionNode[], query: string): ActionNode[] {
  if (!query.trim()) return candidates
  const ranked: Array<{ node: ActionNode; rank: number; order: number }> = []
  for (const [order, node] of candidates.entries()) {
    const codeHit = matchNodeCodeOrNumber(node, query)
    const body = getMarkdownSummary(node.objectiveMarkdown ?? node.markdown)
    const rank = codeHit ? 0 : rankSearchFields([], [body], query)
    if (rank !== -1) ranked.push({ node, rank, order })
  }
  return ranked.sort((a, b) => a.rank - b.rank || a.order - b.order).map(({ node }) => node)
}

/** 按态度与关键词搜索引用（仅搜观点、源表达标题和引用快照，不含双方昵称与目标表达），观点命中优先。 */
export function searchCitationReferences(references: ActionReference[], query: string, stance?: CitationStance): ActionReference[] {
  const citations = references.filter((reference) => reference.isCitation && (!stance || reference.stance === stance))
  if (!query.trim()) return citations
  const ranked: Array<{ reference: ActionReference; rank: number; order: number }> = []
  for (const [order, reference] of citations.entries()) {
    const opinion = reference.opinion ?? ''
    const sourceTitle = reference.source.expressionTitle ?? ''
    const snapshot = getMarkdownSummary(reference.snapshot?.trim() ? reference.snapshot : (reference.source.expressionMarkdown ?? ''))
    const rank = rankSearchFields([opinion], [sourceTitle, snapshot], query)
    if (rank !== -1) ranked.push({ reference, rank, order })
  }
  return ranked.sort((a, b) => a.rank - b.rank || a.order - b.order).map(({ reference }) => reference)
}
