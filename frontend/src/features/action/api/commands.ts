import { postAPI, type BusinessRequestOptions } from '../../../shared/api/client'
import type { ActionContextNode } from '../../../entities/action/api/context'

/** 请求显式传递文档处理意图；JSON 无法保留 undefined，必须区分继承、更新和清空。 */
export type DocumentUpdate = { mode: 'inherit' } | { mode: 'clear' } | { mode: 'update'; title?: string; markdown: string }

/** 对一个来源 Action 的引用态度；缺省 adopt。 */
export type CitationInput = { sourceUuid: string; stance?: 'adopt' | 'doubt' | 'reject'; reason?: string }

/** 发布参数携带引用来源版本，节点编号由服务分配；表达声明处理方式。 */
export type CreateActionInput = {
  graphUuid: string
  generationUuid: string
  parentUuid?: string
  mergedParentUuids: string[]
  sourceVersions: { nodeUuid: string; version: number }[]
  citations: CitationInput[]
  images: { assetUuid: string; alt: string }[]
}

/** 发布一次行动，连同表达、引用和形成对话提交业务接口。 */
export function createAction(input: CreateActionInput, options: BusinessRequestOptions): Promise<ActionContextNode> {
  return postAPI('/api/commands/actions/create', input, options)
}

/** 在已有节点保存连续 AI 对话形成的表达修改，不创建新行动。 */
export function reviseExpression(input: { nodeUuid: string; expectedVersion: number; generationUuid: string }, options: BusinessRequestOptions): Promise<ActionContextNode> {
  return postAPI('/api/commands/expressions/update', input, options)
}

/** 将编辑器内部语义映射到请求：undefined 继承，空白清空，非空更新。 */
export function documentUpdate(markdown: string | undefined): DocumentUpdate {
  return markdown === undefined ? { mode: 'inherit' } : markdown.trim() ? { mode: 'update', markdown } : { mode: 'clear' }
}

/** 删除作者尚未被接续的终端节点。 */
export function deleteAction(input: { nodeUuid: string; expectedVersion: number }, options: BusinessRequestOptions): Promise<unknown> {
  return postAPI('/api/commands/actions/delete', input, options)
}
