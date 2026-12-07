import type { ActionDocumentRevision, ActionExpression, ActionExpressionOrigin, ActionNode } from '../model/types'
import type { ChatMessage } from '../../../shared/model/content'
import { canEditActionDocument, getInheritedActionDocument, updateActionDocument } from './inherited-document'

/** 取得节点的有效表达，只沿主要承接来源继承，主动清空即停止。 */
export function getActionExpression(nodes: ActionNode[], nodeUuid: string): ActionExpression {
  return getInheritedActionDocument(nodes, nodeUuid, 'expressionMarkdown')
}

/** 表达不再继承父节点，因此没有来源节点。 */
export function getActionExpressionOrigin(nodes: ActionNode[], nodeUuid: string): ActionExpressionOrigin | undefined {
  void nodes
  void nodeUuid
  return undefined
}

/** 检查节点是否存在；表达随时可以通过 AI 补充、修改或清空。 */
export function canEditActionExpression(nodes: ActionNode[], nodeUuid: string): boolean {
  return canEditActionDocument(nodes, nodeUuid)
}

/** 只更新当前可编辑节点的表达；空正文表示主动清空，阻断继承。 */
export function updateActionExpression(nodes: ActionNode[], nodeUuid: string, markdown: string, editor: Pick<ActionDocumentRevision, 'authorUuid' | 'createdAt'>): ActionNode[] {
  return updateActionDocument(nodes, nodeUuid, 'expressionMarkdown', markdown, editor)
}

/** 保存 AI 对话形成的新表达及追加消息；保留行动事实和最初对话。 */
export function updateActionExpressionFromConversation(nodes: ActionNode[], nodeUuid: string, markdown: string, editor: Pick<ActionDocumentRevision, 'authorUuid' | 'createdAt'>, conversation: ChatMessage[]): ActionNode[] {
  const messages = conversation.filter((message) => !message.id.startsWith('error-') && message.id !== 'welcome')
  const last = messages.at(-1)
  if (last?.speaker !== 'ai' || !messages.some((message) => message.speaker === 'user')) return nodes
  const updated = updateActionExpression(nodes, nodeUuid, markdown, editor)
  if (updated === nodes) return nodes
  return updated.map((node) => node.uuid === nodeUuid ? { ...node, expressionConversation: messages } : node)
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
