import { getAPI } from '../../../shared/api/client'
import { BusinessRequestError } from '../../../shared/api/errors'
import { API_ERROR_CODES } from '../../../shared/api/contracts'
import { clearAuthToken } from '../../../shared/api/auth-token'
import type { UserProfile } from '../model/types'
import type { GraphView } from '../../graph/api/graphs'
import { actionFromView, type ActionContextNode, type VersionedAction } from '../../action/api/context'

/** 当前账户资料及版本，包含本人邮箱，仅由会话接口返回。 */
export type AccountProfile = UserProfile & { version: number }

/** 当前会话资料；认证使用 localStorage 中的 Bearer token。 */
export type SessionView = { user: AccountProfile; token?: string }

/** 侧栏使用的当前账号统计。 */
export type ProfileStats = { actions: number; expressions: number }

/** 账号统计缓存键，按用户隔离。 */
export const profileStatsKey = (userUuid: string) => ['profiles', userUuid, 'stats'] as const

/** 读取当前账号侧栏统计，不加载完整行动上下文。 */
export function readProfileStats(userUuid: string, signal?: AbortSignal): Promise<ProfileStats> {
  return getAPI('/api/commands/profiles/stats/getInfo', { userUuid }, { signal })
}

/** 读取当前账户；真实服务无有效会话时应返回 10002，开发模拟固定为已登录账号。 */
export async function readSession(signal?: AbortSignal): Promise<SessionView | null> {
  try { return await getAPI('/api/commands/auth/session', {}, { signal }) }
  catch (error) {
    if (error instanceof BusinessRequestError && error.code === API_ERROR_CODES.unauthenticated) { clearAuthToken(); return null }
    throw error
  }
}

export type ProfileActionPage = {
  items: VersionedAction[]
  actions: VersionedAction[]
  graphs: GraphView[]
  total: number
  hasMore: boolean
}

export type ProfileGraphPage = { items: GraphView[]; total: number; hasMore: boolean }

export const profileTabKeys = {
  expressions: (userUuid: string) => ['profiles', userUuid, 'expressions'] as const,
  actions: (userUuid: string) => ['profiles', userUuid, 'actions'] as const,
  citations: (userUuid: string) => ['profiles', userUuid, 'citations'] as const,
  graphs: (userUuid: string) => ['profiles', userUuid, 'graphs'] as const,
  graphCount: (userUuid: string) => ['profiles', userUuid, 'graphCount'] as const,
}

function actionPage(path: `/api/commands/${string}/${string}`, userUuid: string, signal?: AbortSignal) {
  return getAPI<{ items: ActionContextNode[]; actions: ActionContextNode[]; graphs: GraphView[]; total: number; hasMore: boolean }>(path, { userUuid, page: 1, pageSize: 50 }, { signal })
    .then((data) => ({ items: data.items.map(actionFromView), actions: data.actions.map(actionFromView), graphs: data.graphs, total: data.total, hasMore: data.hasMore }))
}

export function readProfileInfo(userUuid: string, signal?: AbortSignal): Promise<UserProfile> {
  return getAPI('/api/commands/profiles/getInfo', { userUuid }, { signal })
}

export function readProfileExpressions(userUuid: string, signal?: AbortSignal): Promise<ProfileActionPage> {
  return actionPage('/api/commands/profiles/expression/getList', userUuid, signal)
}

export function readProfileActions(userUuid: string, signal?: AbortSignal): Promise<ProfileActionPage> {
  return actionPage('/api/commands/profiles/action/getList', userUuid, signal)
}

export function readProfileCitations(userUuid: string, signal?: AbortSignal): Promise<ProfileActionPage> {
  return actionPage('/api/commands/profiles/citation/getList', userUuid, signal)
}

export function readProfileGraphs(userUuid: string, pageSize: number, signal?: AbortSignal): Promise<ProfileGraphPage> {
  return getAPI('/api/commands/profiles/graph/getList', { userUuid, page: 1, pageSize }, { signal })
}

export type DiscoveryUserSort = 'citations' | 'recent'

/** 发现页用户条目中展示的高被引代表表达。 */
export type DiscoveryUserTopExpression = {
  uuid: string
  graphUuid: string
  graphTitle: string
  expressionTitle?: string
  expressionMarkdown: string
  citationCount: number
}

/** 发现页用户条目：聚焦累计被引用次数、态度分布与代表性高被引表达。 */
export type DiscoveryUser = UserProfile & {
  citationCount: number
  adoptCount: number
  doubtCount: number
  rejectCount: number
  expressionCount: number
  topExpressions: DiscoveryUserTopExpression[]
}

export type DiscoveryUserPage = {
  items: DiscoveryUser[]
  page: number
  pageSize: number
  total: number
  hasMore: boolean
}

export const discoveryUserKeys = {
  list: (keyword = '', sort: DiscoveryUserSort = 'citations') => ['feed', 'users', keyword.trim(), sort] as const,
}

/** 读取发现页高被引用户目录，支持昵称或简介搜索及被引用数／最近活跃排序。 */
export function readDiscoveryUsers(
  page: number,
  options?: { keyword?: string; sort?: DiscoveryUserSort; signal?: AbortSignal },
): Promise<DiscoveryUserPage> {
  const query: Record<string, string | number> = { page, pageSize: 20, sort: options?.sort ?? 'citations' }
  const keyword = options?.keyword?.trim()
  if (keyword) query.keyword = keyword
  return getAPI<DiscoveryUserPage>('/api/commands/feed/user/getList', query, { signal: options?.signal })
}
