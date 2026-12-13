import type { ActionNode } from '../model/node-types'
import type { ExpressionSort } from '../ui/ExpressionSortFilter'

function nodeTimestamp(value?: string): number {
  return value ? (Date.parse(value) || 0) : 0
}

/** 按最多引用或最新发布对观点列表排序。 */
export function sortExpressions(nodes: ActionNode[], allActions: ActionNode[], sort: ExpressionSort): ActionNode[] {
  if (sort === 'latest') {
    return [...nodes].sort((a, b) => nodeTimestamp(b.createdAt) - nodeTimestamp(a.createdAt) || b.number - a.number)
  }

  const citationCounts = new Map<string, number>()
  for (const action of allActions) {
    for (const citation of action.citations ?? []) {
      citationCounts.set(citation.sourceUuid, (citationCounts.get(citation.sourceUuid) ?? 0) + 1)
    }
  }

  return [...nodes].sort((a, b) => {
    const ca = a.citationCount ?? citationCounts.get(a.uuid) ?? 0
    const cb = b.citationCount ?? citationCounts.get(b.uuid) ?? 0
    return cb - ca || nodeTimestamp(b.createdAt) - nodeTimestamp(a.createdAt) || b.number - a.number
  })
}
