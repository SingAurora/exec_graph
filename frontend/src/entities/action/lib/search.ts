import { getActionExpression } from './expressions'
import type { ActionNode } from '../model/types'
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
