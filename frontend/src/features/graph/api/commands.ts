import { getAPI, postAPI, type BusinessRequestOptions } from '../../../shared/api/client'
import type { GraphView } from '../../../entities/graph/api/graphs'
import type { CreateGraphInput } from '../model/types'

/** Graph settings accepted by the versioned update command. */
export type UpdateGraphInput = { graphUuid: string; expectedVersion: number; title: string; description: string; avatarAssetUuid: string | null; backgroundAssetUuid: string | null; actionPrompt?: string; expressionPrompt?: string; agreementPrompt?: string }

/** Creates an empty graph; its first action is a separate command. */
export function createGraph(input: CreateGraphInput, options: BusinessRequestOptions): Promise<GraphView> {
  return postAPI('/api/commands/graphs/create', input, options)
}

/** Saves graph identity only if the current version is still editable. */
export function updateGraph(input: UpdateGraphInput, options: BusinessRequestOptions): Promise<GraphView> {
  return postAPI('/api/commands/graphs/update', input, options)
}

/** Removes a graph after server-side participant and node-count checks. */
export function removeGraph(input: { graphUuid: string; expectedVersion: number; expectedNodeCount: number }, options: BusinessRequestOptions): Promise<null> {
  return postAPI('/api/commands/graphs/delete', input, options)
}

/** 设置页展示的三份默认提示词。 */
export type PromptDefaults = { action: string; expression: string; agreement: string }

/** 读取平台默认提示词；图级覆盖值通过图谱更新保存。 */
export function getPromptDefaults(): Promise<PromptDefaults> {
  return getAPI('/api/commands/ai/prompt-defaults')
}
