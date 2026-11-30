import type { ActionDocumentRevision, ActionNode } from '../model/types'
import { getActionParentUuids } from './graph'

type InheritedDocumentField = 'expressionMarkdown'
type InheritedDocument = { markdown: string; sourceNode?: ActionNode }

/** 只有尚未被承接的节点可编辑表达，避免改写后来节点已经引用的内容。 */
export function canEditActionDocument(nodes: ActionNode[], nodeUuid: string): boolean {
  const node = nodes.find((item) => item.uuid === nodeUuid)
  return Boolean(node
    && !nodes.some((item) => item.graphUuid === node.graphUuid && getActionParentUuids(item).includes(nodeUuid)))
}

/** 修改本节点的表达及编辑信息；不继承父节点表达。 */
export function updateActionDocument(nodes: ActionNode[], nodeUuid: string, field: InheritedDocumentField, markdown: string, editor: Pick<ActionDocumentRevision, 'authorUuid' | 'createdAt'>): ActionNode[] {
  if (!canEditActionDocument(nodes, nodeUuid)) return nodes
  const previous = (nodes.find((node) => node.uuid === nodeUuid)?.[field] ?? '').trim()
  const next = markdown.trim()
  if (next === previous) return nodes
  const revision: ActionDocumentRevision = { ...editor, kind: !next ? 'clear' : previous ? 'modify' : 'supplement' }
  return nodes.map((node) => node.uuid === nodeUuid ? { ...node, expressionMarkdown: next, expressionSupplement: revision } : node)
}

/** 返回当前节点自己的表达；表达不存在时为空，不再沿父节点继承。 */
export function getInheritedActionDocument(nodes: ActionNode[], nodeUuid: string, field: InheritedDocumentField): InheritedDocument {
  const node = nodes.find((item) => item.uuid === nodeUuid)
  return { markdown: node?.[field] ?? '', sourceNode: node }
}

/** 批量解析各节点自己的表达，不使用祖先副本。 */
export function getInheritedActionDocuments(nodes: ActionNode[], field: InheritedDocumentField): Map<string, InheritedDocument> {
  return new Map(nodes.map((node) => [node.uuid, { markdown: node[field] ?? '', sourceNode: node }]))
}
