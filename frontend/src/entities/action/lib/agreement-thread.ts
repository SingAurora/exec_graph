import type { ActionNode } from '../model/types'
import { getActionParentUuids } from './graph'

export type AgreementThreadEntry = { node: ActionNode; depth: number }

/** 从引用终点回到行动树的根，再按父子（含合入）顺序展开整条回复串。 */
export function getAgreementThread(actions: ActionNode[], targetUuid: string): AgreementThreadEntry[] {
  const byId = new Map(actions.map((node) => [node.uuid, node]))
  const target = byId.get(targetUuid)
  if (!target) return []
  const graphNodes = actions.filter((node) => node.graphUuid === target.graphUuid)
  const graphById = new Map(graphNodes.map((node) => [node.uuid, node]))
  let root = target
  const seen = new Set<string>()
  while (root.parentUuid && graphById.has(root.parentUuid) && !seen.has(root.uuid)) {
    seen.add(root.uuid)
    root = graphById.get(root.parentUuid)!
  }
  const children = new Map<string, ActionNode[]>()
  for (const node of graphNodes) {
    for (const parentUuid of getActionParentUuids(node)) {
      if (!graphById.has(parentUuid)) continue
      const list = children.get(parentUuid) ?? []
      list.push(node)
      children.set(parentUuid, list)
    }
  }
  for (const list of children.values()) list.sort((left, right) => left.number - right.number)
  const entries: AgreementThreadEntry[] = []
  const visited = new Set<string>()
  const walk = (node: ActionNode, depth: number) => {
    if (visited.has(node.uuid)) return
    visited.add(node.uuid)
    entries.push({ node, depth })
    for (const child of children.get(node.uuid) ?? []) walk(child, depth + 1)
  }
  walk(root, 0)
  return entries
}
