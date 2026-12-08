import type { ActionNode } from '../model/types'
import type { ExpressionSort } from '../ui/ExpressionSortFilter'

function nodeTimestamp(value?: string): number {
  return value ? (Date.parse(value) || 0) : 0
}

/** 按最多引用、近期活跃或最新发布对表达列表排序。 */
export function sortExpressions(nodes: ActionNode[], allActions: ActionNode[], sort: ExpressionSort): ActionNode[] {
  if (sort === 'latest') {
    return [...nodes].sort((a, b) => nodeTimestamp(b.createdAt) - nodeTimestamp(a.createdAt) || b.number - a.number)
  }

  const citationCounts = new Map<string, number>()
  const latestCitationAt = new Map<string, number>()
  for (const action of allActions) {
    for (const citation of action.citations ?? []) {
      citationCounts.set(citation.sourceUuid, (citationCounts.get(citation.sourceUuid) ?? 0) + 1)
      const citationTs = nodeTimestamp(citation.createdAt || action.createdAt)
      if (citationTs > (latestCitationAt.get(citation.sourceUuid) ?? 0)) {
        latestCitationAt.set(citation.sourceUuid, citationTs)
      }
    }
  }

  if (sort === 'recent') {
    return [...nodes].sort((a, b) => {
      const aActive = Math.max(nodeTimestamp(a.createdAt), nodeTimestamp(a.expressionSupplement?.createdAt), latestCitationAt.get(a.uuid) ?? 0)
      const bActive = Math.max(nodeTimestamp(b.createdAt), nodeTimestamp(b.expressionSupplement?.createdAt), latestCitationAt.get(b.uuid) ?? 0)
      return bActive - aActive || nodeTimestamp(b.createdAt) - nodeTimestamp(a.createdAt) || b.number - a.number
    })
  }

  return [...nodes].sort((a, b) => {
    const ca = a.citationCount ?? citationCounts.get(a.uuid) ?? 0
    const cb = b.citationCount ?? citationCounts.get(b.uuid) ?? 0
    return cb - ca || nodeTimestamp(b.createdAt) - nodeTimestamp(a.createdAt) || b.number - a.number
  })
}
