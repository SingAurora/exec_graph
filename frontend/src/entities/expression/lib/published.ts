import type { ActionNode } from '../model/node-types'
import { getActionExpression, sortActionsNewestFirst } from './expressions'

/** 所有节点只要拥有有效表达就进入列表；图详情、首页、关注和个人页共用同一条规则。 */
export function getPublishedExpressions(actions: ActionNode[], authorUuids?: string[]): ActionNode[] {
  const graphs = new Map<string, ActionNode[]>()
  for (const node of actions) {
    const nodes = graphs.get(node.graphUuid) ?? []
    nodes.push(node)
    graphs.set(node.graphUuid, nodes)
  }
  const expressions = [...graphs.values()].flatMap((nodes) => nodes.filter((node) =>
    (!authorUuids || authorUuids.includes(node.authorUuid)) && Boolean(getActionExpression(nodes, node.uuid).markdown.trim())))
  return sortActionsNewestFirst(expressions)
}
