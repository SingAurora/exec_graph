import { getAPI } from '../../../shared/api/client'

export type ExpressionEngagement = { expressionNodeUuid: string; likeCount: number; commentCount: number }

export function readExpressionEngagement(nodeUuids: string[], signal?: AbortSignal): Promise<ExpressionEngagement[]> {
  if (nodeUuids.length === 0) return Promise.resolve([])
  return getAPI<ExpressionEngagement[]>('/api/commands/engagement/expression/getList', { expressionNodeUuids: nodeUuids.join(',') }, { signal })
}
