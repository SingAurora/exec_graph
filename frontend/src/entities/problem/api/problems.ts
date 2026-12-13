import { getAPI, postAPI, type BusinessRequestOptions } from '../../../shared/api/client'
import type {
  ProblemAnswerPage,
  ProblemAnswerView,
  ProblemFeedSort,
  ProblemKind,
  ProblemPage,
  ProblemView,
} from '../model/types'

export type CreateProblemInput = {
  graphUuid: string
  kind: ProblemKind
  title: string
  ruleText: string
}

export type UpdateProblemInput = {
  problemUuid: string
  expectedVersion: number
  kind: ProblemKind
  title: string
  ruleText: string
}

export type SubmitProblemAnswerInput = {
  problemUuid: string
  nodeUuid: string
}

export const problemKeys = {
  list: (graphUuid: string, page = 1, keyword = '', sort: ProblemFeedSort = 'answers') => ['problems', 'list', graphUuid, page, keyword.trim(), sort] as const,
  feed: (keyword = '', sort: ProblemFeedSort = 'answers') => ['feed', 'problems', keyword.trim(), sort] as const,
  detail: (problemUuid: string) => ['problems', 'detail', problemUuid] as const,
  answers: (problemUuid: string, page = 1) => ['problems', 'answers', problemUuid, page] as const,
}

export function readDiscoveryProblems(
  page = 1,
  options?: { keyword?: string; sort?: ProblemFeedSort; signal?: AbortSignal },
): Promise<ProblemPage> {
  const query: Record<string, string | number> = { page, pageSize: 20 }
  const keyword = options?.keyword?.trim()
  if (keyword) query.keyword = keyword
  if (options?.sort) query.sort = options.sort
  return getAPI('/api/commands/feed/problem/getList', query, { signal: options?.signal })
}

export function readProblems(
  graphUuid: string,
  page = 1,
  pageSize = 20,
  signal?: AbortSignal,
  keyword?: string,
  sort?: ProblemFeedSort,
): Promise<ProblemPage> {
  const query: Record<string, string | number> = { graphUuid, page, pageSize }
  const trimmed = keyword?.trim()
  if (trimmed) query.keyword = trimmed
  if (sort) query.sort = sort
  return getAPI('/api/commands/problems/getList', query, { signal })
}

export function readProblem(problemUuid: string, signal?: AbortSignal): Promise<ProblemView> {
  return getAPI('/api/commands/problems/getInfo', { problemUuid }, { signal })
}

export function readProblemAnswers(
  problemUuid: string,
  page = 1,
  pageSize = 30,
  signal?: AbortSignal,
): Promise<ProblemAnswerPage> {
  return getAPI('/api/commands/problems/answer/getList', { problemUuid, page, pageSize }, { signal })
}

export function createProblem(input: CreateProblemInput, options: BusinessRequestOptions = {}): Promise<ProblemView> {
  return postAPI('/api/commands/problems/create', input, {
    idempotencyKey: options.idempotencyKey ?? crypto.randomUUID(),
    ...options,
  })
}

export function updateProblem(input: UpdateProblemInput, options: BusinessRequestOptions = {}): Promise<ProblemView> {
  return postAPI('/api/commands/problems/update', input, options)
}

export function submitProblemAnswer(
  input: SubmitProblemAnswerInput,
  options: BusinessRequestOptions = {},
): Promise<ProblemAnswerView> {
  return postAPI('/api/commands/problems/answer/create', input, {
    timeoutMs: 110_000,
    idempotencyKey: options.idempotencyKey ?? crypto.randomUUID(),
    ...options,
  })
}
