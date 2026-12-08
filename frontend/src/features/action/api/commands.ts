import { postAPI, type BusinessRequestOptions } from '../../../shared/api/client'
import type { ActionContextNode } from '../../../entities/action/api/context'

/** 表达文档的显式处理意图。 */
export type DocumentUpdate = { mode: 'inherit' } | { mode: 'clear' } | { mode: 'update'; title?: string; markdown: string }

/** 引用另一个人的表达；版本用于检测来源变化，每条引用都必须填写观点。 */
export type CitationInput = { sourceUuid: string; version: number; stance?: 'adopt' | 'doubt' | 'reject'; opinion: string }

/** 直接创建节点：行动由用户填写，表达及正式引用随后在节点通过 AI 生成。 */
export type CreateActionInput = {
  graphUuid: string
  parentUuid?: string
  parentVersion?: number
  actionMarkdown: string
}

/** 修改作者自己发布的行动正文；不影响已有表达与引用。 */
export type UpdateActionInput = {
  nodeUuid: string
  expectedVersion: number
  actionMarkdown: string
}

/** 直接创建节点，不经过 AI。 */
export function createAction(input: CreateActionInput, options: BusinessRequestOptions): Promise<ActionContextNode> {
  return postAPI('/api/commands/actions/create', input, options)
}

/** 修改当前节点作者发布的行动正文，不触碰表达和引用关系。 */
export function updateAction(input: UpdateActionInput, options: BusinessRequestOptions): Promise<ActionContextNode> {
  return postAPI('/api/commands/actions/update', input, options)
}

/** 直接清空当前节点的表达，并清理发出的引用、轻表态与精选记录。 */
export type ClearExpressionInput = {
  nodeUuid: string
  expectedVersion: number
}

/** 在已有节点保存连续 AI 对话形成的表达修改，不创建新行动。 */
export function reviseExpression(input: { nodeUuid: string; expectedVersion: number; generationUuid: string }, options: BusinessRequestOptions): Promise<ActionContextNode> {
  return postAPI('/api/commands/expressions/update', input, options)
}

/** 直接清空当前节点作者发布的表达，保留行动正文与他人引用快照。 */
export function clearExpression(input: ClearExpressionInput, options: BusinessRequestOptions): Promise<ActionContextNode> {
  return postAPI('/api/commands/expressions/clear', input, options)
}

/** 删除作者尚未被接续的终端节点。 */
export function deleteAction(input: { nodeUuid: string; expectedVersion: number }, options: BusinessRequestOptions): Promise<unknown> {
  return postAPI('/api/commands/actions/delete', input, options)
}
