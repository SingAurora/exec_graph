import { getAPI, postAPI } from '../../../shared/api/client'
import { postBusinessSSE } from '../../../shared/api/sse'
import type { ExpressionSort } from '../../expression/ui/ExpressionSortFilter'
import type {
  ExpressionCitationPage,
  ExpressionDetailView,
  ExpressionDraftResolvedView,
  ExpressionGenerateStreamEvent,
  ExpressionPage,
  ExpressionTagsView,
  ExpressionView,
  GenerateExpressionInput,
  GenerateExpressionResult,
  GraphCitationNetwork,
  UserTagListView,
} from '../model/types'

export const expressionKeys = {
  all: ['expressions'] as const,
  detail: (expressionUuid: string) => ['expressions', 'detail', expressionUuid] as const,
  graphList: (graphUuid: string, keyword = '', sort: ExpressionSort = 'citations', tag = '', tagPrefix = '') =>
    ['expressions', 'graph', graphUuid, keyword.trim(), sort, tag.trim(), tagPrefix.trim()] as const,
  graphNetwork: (graphUuid: string) => ['expressions', 'network', graphUuid] as const,
  profileList: (userUuid: string, keyword = '', sort: ExpressionSort = 'latest') =>
    ['expressions', 'profile', userUuid, keyword.trim(), sort] as const,
  highlights: (userUuid: string) => ['expressions', 'highlights', userUuid] as const,
  feed: (keyword = '', sort: ExpressionSort = 'citations', tag = '', tagPrefix = '') =>
    ['expressions', 'feed', keyword.trim(), sort, tag.trim(), tagPrefix.trim()] as const,
  following: () => ['expressions', 'following'] as const,
  followingCitations: () => ['expressions', 'following-citations'] as const,
  userTags: (graphUuid = '') => ['expressions', 'user-tags', graphUuid] as const,
}

export function readExpressionDetail(expressionUuid: string, signal?: AbortSignal): Promise<ExpressionDetailView> {
  return getAPI<ExpressionDetailView>('/api/commands/expressions/getInfo', { expressionUuid }, { signal })
}

export function readGraphExpressions(
  graphUuid: string,
  options?: {
    keyword?: string
    tag?: string
    tagPrefix?: string
    onlyTagged?: boolean
    sort?: ExpressionSort
    page?: number
    pageSize?: number
    signal?: AbortSignal
  },
): Promise<ExpressionPage> {
  const query: Record<string, string | number | boolean> = {
    page: options?.page ?? 1,
    pageSize: options?.pageSize ?? 20,
    sort: options?.sort ?? 'citations',
  }
  const trimmedGraphUuid = graphUuid.trim()
  if (trimmedGraphUuid) query.graphUuid = trimmedGraphUuid
  const keyword = options?.keyword?.trim()
  if (keyword) query.keyword = keyword
  const tag = options?.tag?.trim()
  const tagPrefix = options?.tagPrefix?.trim()
  if (tag) query.tag = tag
  else if (tagPrefix) query.tagPrefix = tagPrefix
  else if (options?.onlyTagged) query.onlyTagged = true
  return getAPI<ExpressionPage>('/api/commands/expressions/getList', query, { signal: options?.signal })
}

export function readUserExpressionTags(graphUuid?: string, signal?: AbortSignal): Promise<UserTagListView> {
  const query = graphUuid ? { graphUuid } : undefined
  return getAPI<UserTagListView>('/api/commands/expressions/tag/getList', query, { signal })
}

export function setExpressionTags(expressionUuid: string, tags: string[]): Promise<ExpressionTagsView> {
  return postAPI<ExpressionTagsView, { expressionUuid: string; tags: string[] }>(
    '/api/commands/expressions/tag/set',
    { expressionUuid, tags },
  )
}

export function readProfileExpressionPage(
  userUuid: string,
  options?: { keyword?: string; sort?: ExpressionSort; page?: number; pageSize?: number; signal?: AbortSignal },
): Promise<ExpressionPage> {
  const query: Record<string, string | number> = {
    userUuid,
    page: options?.page ?? 1,
    pageSize: options?.pageSize ?? 20,
    sort: options?.sort ?? 'latest',
  }
  const keyword = options?.keyword?.trim()
  if (keyword) query.keyword = keyword
  return getAPI<ExpressionPage>('/api/commands/profiles/expression/getList', query, { signal: options?.signal })
}

export function readFeedExpressions(
  options?: {
    keyword?: string
    tag?: string
    tagPrefix?: string
    onlyTagged?: boolean
    sort?: ExpressionSort
    page?: number
    pageSize?: number
    signal?: AbortSignal
  },
): Promise<ExpressionPage> {
  const query: Record<string, string | number | boolean> = {
    page: options?.page ?? 1,
    pageSize: options?.pageSize ?? 20,
    sort: options?.sort ?? 'citations',
  }
  const keyword = options?.keyword?.trim()
  if (keyword) query.keyword = keyword
  const tag = options?.tag?.trim()
  const tagPrefix = options?.tagPrefix?.trim()
  if (tag) query.tag = tag
  else if (tagPrefix) query.tagPrefix = tagPrefix
  else if (options?.onlyTagged) query.onlyTagged = true
  return getAPI<ExpressionPage>('/api/commands/feed/expression/getList', query, { signal: options?.signal })
}

export function readProfileHighlightExpressions(userUuid: string, signal?: AbortSignal): Promise<{ items: ExpressionView[] }> {
  return getAPI<{ items: ExpressionView[] }>('/api/commands/profiles/highlight/getList', { userUuid }, { signal })
}

export function readFollowingExpressionPage(page = 1, pageSize = 20, signal?: AbortSignal): Promise<ExpressionPage> {
  return getAPI<ExpressionPage>('/api/commands/following/expression/getList', { page, pageSize }, { signal })
}

export function readFollowingCitationPage(page = 1, pageSize = 20, signal?: AbortSignal): Promise<ExpressionCitationPage> {
  return getAPI<ExpressionCitationPage>('/api/commands/following/citation/getList', { page, pageSize }, { signal })
}

export function readGraphCitationNetwork(graphUuid: string, signal?: AbortSignal): Promise<GraphCitationNetwork> {
  return getAPI<GraphCitationNetwork>('/api/commands/expressions/graph/getInfo', { graphUuid }, { signal })
}

/** 按云端草稿中保存的 UUID 指针批量还原写观点实时会话、生成草稿与有效关联。 */
export function resolveExpressionDraft(
  input: {
    graphUuid: string
    conversationUuid?: string
    generationUuid?: string
    problemUuid?: string
    actionUuids?: string[]
    citationUuids?: string[]
  },
  signal?: AbortSignal,
): Promise<ExpressionDraftResolvedView> {
  return getAPI<ExpressionDraftResolvedView>(
    '/api/commands/expressions/draft/getInfo',
    {
      graphUuid: input.graphUuid,
      conversationUuid: input.conversationUuid || undefined,
      generationUuid: input.generationUuid || undefined,
      problemUuid: input.problemUuid || undefined,
      actionUuid: input.actionUuids?.length ? input.actionUuids : undefined,
      citationUuid: input.citationUuids?.length ? input.citationUuids : undefined,
    },
    { signal },
  )
}

/** 基于图规范、个人行动依据、引用观点与对话输入，调用平台固定 AI 推理生成候选表达。 */
export function generateExpression(input: GenerateExpressionInput): Promise<GenerateExpressionResult> {
  return postAPI<GenerateExpressionResult, GenerateExpressionInput>(
    '/api/commands/expressions/chat/generate',
    input,
    { timeoutMs: 110_000 },
  )
}

/** 以 SSE 实时流式推送方式调用平台固定 AI，在工具检索与整理阶段即时回调进度事件并最终返回完整生成结果。 */
export async function generateExpressionStream(
  input: GenerateExpressionInput,
  onProgress?: (event: ExpressionGenerateStreamEvent) => void,
  signal?: AbortSignal,
): Promise<GenerateExpressionResult> {
  let finalResult: GenerateExpressionResult | null = null
  let streamError = ''
  await postBusinessSSE<ExpressionGenerateStreamEvent, GenerateExpressionInput>(
    '/api/commands/expressions/chat/generate',
    input,
    (event) => {
      onProgress?.(event)
      if (event.type === 'result' && event.result) {
        finalResult = event.result
      } else if (event.type === 'error') {
        streamError = event.error || '平台 AI 推理失败，请重试'
      }
    },
    { timeoutMs: 110_000, signal },
  )
  if (streamError) {
    throw new Error(streamError)
  }
  if (!finalResult) {
    throw new Error('平台 AI 未返回完整结果，请重试')
  }
  return finalResult
}

export function createExpression(generationUuid: string): Promise<ExpressionView> {
  return postAPI<ExpressionView, { generationUuid: string }>('/api/commands/expressions/create', { generationUuid })
}

export function updateExpression(input: { expressionUuid: string; generationUuid: string; version: number }): Promise<ExpressionView> {
  return postAPI<ExpressionView, { expressionUuid: string; generationUuid: string; version: number }>('/api/commands/expressions/update', input)
}

export function deleteExpression(expressionUuid: string): Promise<{ deleted: boolean }> {
  return postAPI<{ deleted: boolean }, { expressionUuid: string }>('/api/commands/expressions/delete', { expressionUuid })
}
