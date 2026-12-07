import type { Graph } from '../../../entities/graph/model/types'

/** 图设置草稿字段；用于脏值对比与默认提示词还原判断。 */
export type GraphSettingsDraft = {
  title: string
  description: string
  descriptionMarkdown: boolean
  avatar: string
  backgroundImage: string
  expressionPrompt: string
}

/** 规范化表达提示词：内容与平台默认一致时返回空字符串以继续跟随平台默认。 */
export function normalizeGraphPrompt(value: string, defaultPrompt?: string): string {
  const trimmed = value.trim()
  if (defaultPrompt !== undefined && trimmed === defaultPrompt.trim()) return ''
  return trimmed
}

/** 判断图设置表单是否存在未保存的修改。 */
export function isGraphSettingsDirty(graph: Graph, draft: GraphSettingsDraft, defaultPrompt?: string): boolean {
  return (
    draft.title.trim() !== graph.title.trim()
    || draft.description.trim() !== graph.description.trim()
    || draft.descriptionMarkdown !== (graph.descriptionMarkdown ?? false)
    || draft.avatar.trim() !== (graph.avatar ?? '').trim()
    || draft.backgroundImage.trim() !== (graph.backgroundImage ?? '').trim()
    || normalizeGraphPrompt(draft.expressionPrompt, defaultPrompt) !== (graph.expressionPrompt ?? '').trim()
  )
}

/** 当前提示词与已加载平台默认不一致时，允许一键恢复默认。 */
export function canRestoreDefaultGraphPrompt(currentPrompt: string, defaultPrompt?: string): boolean {
  return Boolean(defaultPrompt && currentPrompt.trim() !== defaultPrompt.trim())
}
