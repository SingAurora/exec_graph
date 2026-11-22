import { getAPI, postAPI } from '../../../shared/api/client'

export type CommentAuthor = { uuid: string; name: string; avatar: string }
export type ExpressionComment = {
  uuid: string
  expressionNodeUuid: string
  parentUuid?: string
  body: string
  author?: CommentAuthor
  createdAt: string
  canDelete: boolean
}
export type CommentPage = { items: ExpressionComment[]; total: number; page: number; pageSize: number }

const path = '/api/commands/comments/expression'
export const commentKeys = {
  list: (nodeUuid: string, page: number) => ['comments', nodeUuid, page] as const,
}

export function readExpressionComments(nodeUuid: string, page: number, signal?: AbortSignal): Promise<CommentPage> {
  return getAPI<CommentPage>(`${path}/getList`, { expressionNodeUuid: nodeUuid, page, pageSize: 20 }, { signal })
}

export function createExpressionComment(input: { expressionNodeUuid: string; body: string; parentUuid?: string }): Promise<ExpressionComment> {
  return postAPI(`${path}/create`, input)
}

export function deleteExpressionComment(commentUuid: string): Promise<unknown> {
  return postAPI(`${path}/delete`, { commentUuid })
}
