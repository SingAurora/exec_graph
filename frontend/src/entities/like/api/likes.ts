import { getAPI, postAPI } from '../../../shared/api/client'

export type ExpressionLike = { expressionNodeUuid: string; liked: boolean; count: number }

export function readExpressionLike(nodeUuid: string, signal?: AbortSignal): Promise<ExpressionLike> {
  return getAPI<ExpressionLike>('/api/commands/likes/expression/getInfo', { expressionNodeUuid: nodeUuid }, { signal })
}

export function setExpressionLike(input: { expressionNodeUuid: string; liked: boolean }): Promise<ExpressionLike> {
  return postAPI('/api/commands/likes/expression/set', input)
}
