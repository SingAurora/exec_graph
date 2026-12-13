import type { ProblemKind } from '../../../entities/problem/model/types'

export type ProblemGraphHighlight = {
  problemUuid: string
  title: string
  kind?: ProblemKind
  focusNodeUuid?: string
  answerNodeUuids: string[]
}

export type HighlightEdgeRef = {
  uuid: string
  sourceUuid: string
  targetUuid: string
}

export type ProblemHighlightResult = {
  active: boolean
  focusId?: string
  answerIds: Set<string>
  upstreamContextIds: Set<string>
  internalEdgeIds: Set<string>
  contextEdgeIds: Set<string>
  outsideEdgeIds: Set<string>
}

/**
 * 计算问题详情聚焦态下的三层高亮集合：
 * 1. focusId（主焦点：定义型=当前最佳 / 交流型=最新回答）
 * 2. answerIds + internalEdgeIds（本题全部有效回答及回答间演进引用边）
 * 3. upstreamContextIds + contextEdgeIds（回答直接引用的上游参考节点与连边），其余节点/边柔和降噪。
 */
export function computeProblemHighlightSets(
  highlight: ProblemGraphHighlight | null | undefined,
  nodeIdsInGraph: Set<string>,
  edges: HighlightEdgeRef[],
): ProblemHighlightResult {
  const empty: ProblemHighlightResult = {
    active: false,
    focusId: undefined,
    answerIds: new Set(),
    upstreamContextIds: new Set(),
    internalEdgeIds: new Set(),
    contextEdgeIds: new Set(),
    outsideEdgeIds: new Set(),
  }
  if (!highlight) return empty

  const answerIds = new Set<string>()
  for (const id of highlight.answerNodeUuids) {
    if (nodeIdsInGraph.has(id)) answerIds.add(id)
  }
  if (highlight.focusNodeUuid && nodeIdsInGraph.has(highlight.focusNodeUuid)) {
    answerIds.add(highlight.focusNodeUuid)
  }
  if (answerIds.size === 0) return empty

  const focusId = highlight.focusNodeUuid && nodeIdsInGraph.has(highlight.focusNodeUuid)
    ? highlight.focusNodeUuid
    : [...answerIds][0]

  const upstreamContextIds = new Set<string>()
  const internalEdgeIds = new Set<string>()
  const contextEdgeIds = new Set<string>()
  const outsideEdgeIds = new Set<string>()

  for (const edge of edges) {
    const srcIsAnswer = answerIds.has(edge.sourceUuid)
    const tgtIsAnswer = answerIds.has(edge.targetUuid)
    if (srcIsAnswer && tgtIsAnswer) {
      internalEdgeIds.add(edge.uuid)
    } else if (!srcIsAnswer && tgtIsAnswer && nodeIdsInGraph.has(edge.sourceUuid)) {
      upstreamContextIds.add(edge.sourceUuid)
      contextEdgeIds.add(edge.uuid)
    } else {
      outsideEdgeIds.add(edge.uuid)
    }
  }

  return {
    active: true,
    focusId,
    answerIds,
    upstreamContextIds,
    internalEdgeIds,
    contextEdgeIds,
    outsideEdgeIds,
  }
}
