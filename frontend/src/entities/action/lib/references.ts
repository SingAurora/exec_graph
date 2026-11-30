import type { ActionCitation, ActionNode } from '../model/types'
import { getActionParentUuids } from './graph'

/** 一条引用边的展示模型：target Paper 引用 source Action。 */
export type ActionReference = {
  uuid: string
  source: ActionNode
  target: ActionNode
  sameAuthor: boolean
  incorporated: boolean
  stance: 'adopt' | 'doubt' | 'reject'
  reason?: string
  snapshot: string
}

/** 从节点 citations 还原箭头；缺省态度为 adopt。 */
export function getActionReferences(actions: ActionNode[]): ActionReference[] {
  const byId = new Map(actions.map((node) => [node.uuid, node]))
  return actions.flatMap((target) => getActionParentUuids(target).flatMap((sourceUuid): ActionReference[] => {
    const source = byId.get(sourceUuid)
    if (!source || source.graphUuid !== target.graphUuid) return []
    const citation = target.citations?.find((item) => item.sourceUuid === sourceUuid)
    return [{
      uuid: `${source.uuid}:${target.uuid}`,
      source,
      target,
      sameAuthor: source.authorUuid === target.authorUuid,
      incorporated: source.uuid !== target.parentUuid,
      stance: citation?.stance ?? 'adopt',
      reason: citation?.reason,
      snapshot: citation?.snapshot ?? source.objectiveMarkdown ?? source.markdown,
    }]
  }))
}

/** 当前节点直接引用的 Action。 */
export function getActionSourceCitations(actions: ActionNode[], nodeUuid: string): Array<ActionCitation & { source: ActionNode; incorporated: boolean }> {
  const byId = new Map(actions.map((node) => [node.uuid, node]))
  const target = byId.get(nodeUuid)
  if (!target) return []
  return (target.citations ?? []).flatMap((citation) => {
    const source = byId.get(citation.sourceUuid)
    return source && source.graphUuid === target.graphUuid ? [{ ...citation, source, incorporated: source.uuid !== target.parentUuid }] : []
  })
}
