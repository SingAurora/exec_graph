import type { ActionCitation, ActionNode, CitationStance } from '../model/node-types'
import { getActionParentUuids } from './graph'

/** 一条图边：target Paper 引用 source 表达；isCitation=false 表示行动接续。 */
export type ActionReference = {
  uuid: string
  source: ActionNode
  target: ActionNode
  sameAuthor: boolean
  incorporated: boolean
  isCitation: boolean
  stance?: CitationStance
  opinion?: string
  snapshot: string
  createdAt?: string
}

/** 从节点 citations 还原引用表达边；接续边没有引用态度。 */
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
      isCitation: Boolean(citation),
      stance: citation?.stance,
      opinion: citation?.opinion,
      snapshot: citation?.snapshot ?? source.expressionMarkdown ?? '',
      createdAt: citation?.createdAt,
    }]
  }))
}

/** 当前 Paper 对其他人的表达的直接引用。 */
export function getActionSourceCitations(actions: ActionNode[], nodeUuid: string): Array<ActionCitation & { source: ActionNode; incorporated: boolean }> {
  const byId = new Map(actions.map((node) => [node.uuid, node]))
  const target = byId.get(nodeUuid)
  if (!target) return []
  return (target.citations ?? []).flatMap((citation) => {
    const source = byId.get(citation.sourceUuid)
    return source && source.graphUuid === target.graphUuid ? [{ ...citation, source, incorporated: source.uuid !== target.parentUuid }] : []
  })
}
