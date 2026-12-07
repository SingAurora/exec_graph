import { getAPI, postAPI } from '../../../shared/api/client'
import type { CitationStance } from '../../../entities/action/model/types'
import type { UserProfile } from '../../../entities/profile/model/types'

/** 表达下方任意人的轻表态记录。 */
export type ExpressionStanceItem = {
  uuid: string
  nodeUuid: string
  userUuid: string
  author?: UserProfile
  stance: CitationStance
  opinion: string
  createdAt: string
  updatedAt: string
}

/** 分态统计计数。 */
export type ExpressionStanceCounts = {
  adopt: number
  doubt: number
  reject: number
}

/** 表达轻表态列表及分态计数。 */
export type ExpressionStanceList = {
  items: ExpressionStanceItem[]
  counts: ExpressionStanceCounts
}

export const expressionStanceKeys = {
  list: (nodeUuid: string) => ['expression-stance', nodeUuid] as const,
}

/** 读取指定节点表达下的轻表态列表及分态计数。 */
export function listExpressionStances(nodeUuid: string, signal?: AbortSignal): Promise<ExpressionStanceList> {
  return getAPI('/api/commands/expressions/stance/getList', { nodeUuid }, { signal })
}

/** 发表或更新当前登录用户对指定表达的认可、质疑或反对表态及说明。 */
export function setExpressionStance(input: { nodeUuid: string; stance: CitationStance; opinion: string }): Promise<ExpressionStanceList> {
  return postAPI('/api/commands/expressions/stance/set', input)
}

/** 撤回当前登录用户对指定表达的表态。 */
export function deleteExpressionStance(nodeUuid: string): Promise<ExpressionStanceList> {
  return postAPI('/api/commands/expressions/stance/delete', { nodeUuid })
}
