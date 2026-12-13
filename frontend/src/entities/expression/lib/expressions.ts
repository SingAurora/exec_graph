import type { ActionExpression, ActionExpressionOrigin, ActionNode } from '../model/node-types'

/** 取得当前节点的观点正文（不再沿父节点继承）。 */
export function getActionExpression(nodes: ActionNode[], nodeUuid: string): ActionExpression {
  const node = nodes.find((item) => item.uuid === nodeUuid)
  const markdown = node?.expressionMarkdown?.trim() ?? ''
  return markdown ? { markdown: node!.expressionMarkdown!, sourceNode: node } : { markdown: '' }
}

/** 观点不再继承父节点，始终返回 undefined。 */
export function getActionExpressionOrigin(nodes: ActionNode[], nodeUuid: string): ActionExpressionOrigin | undefined {
  void nodes
  void nodeUuid
  return undefined
}

/** 找到未被其他节点引用的路线终点，包含孤立起点，按发布时间倒序排列。 */
export function getActionExpressionNodes(nodes: ActionNode[]): ActionNode[] {
  const referenced = new Set(nodes.flatMap((node) => [
    ...(node.parentUuid ? [node.parentUuid] : []),
    ...(node.mergedParentUuids ?? []),
  ]))
  return sortActionsNewestFirst(nodes.filter((node) => !referenced.has(node.uuid)))
}

/** 按发布时间倒序；同一时间用稳定节点编号兜底，不修改传入数组。 */
export function sortActionsNewestFirst(nodes: ActionNode[]): ActionNode[] {
  return [...nodes].sort((a, b) => (Date.parse(b.createdAt) || 0) - (Date.parse(a.createdAt) || 0) || b.number - a.number)
}
