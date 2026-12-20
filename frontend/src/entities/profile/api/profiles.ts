import { getAPI } from '../../../shared/api/client'
import { BusinessRequestError } from '../../../shared/api/errors'
import { API_ERROR_CODES } from '../../../shared/api/contracts'
import { clearAuthToken } from '../../../shared/api/auth-token'
import type { UserProfile } from '../model/types'
import type { GraphView } from '../../graph/api/graphs'
import type { GraphSort } from '../../graph/ui/GraphSortFilter'
import type { ProblemFeedSort, ProblemPage } from '../../problem/model/types'
import type { ExpressionSort } from '../../expression/ui/ExpressionSortFilter'

/** 当前账户资料及版本，包含本人邮箱，仅由会话接口返回。 */
export type AccountProfile = UserProfile & { version: number }

/** 当前会话资料；认证使用 localStorage 中的 Bearer token。 */
export type SessionView = { user: AccountProfile; token?: string }

/** 个人资料卡与主页共用的账号统计。 */
export type ProfileStats = {
  actions: number
  expressions: number
  citations: number
  adoptCitations?: number
  doubtCitations?: number
  rejectCitations?: number
}

/** 账号统计缓存键，按用户隔离。 */
export const profileStatsKey = (userUuid: string) => ['profiles', userUuid, 'stats'] as const

/** 读取当前账号侧栏统计，不加载完整行动上下文。 */
export function readProfileStats(userUuid: string, signal?: AbortSignal): Promise<ProfileStats> {
  return getAPI('/api/commands/profiles/stats/getInfo', { userUuid }, { signal })
}

/** 个人主页引用关系网络中的对端用户及总互动频次。 */
export type ProfileCitationPeer = {
  uuid: string
  name: string
  avatar: string
  interactionCount: number
}

/** 个人主页作者与其他用户之间的跨引文图引用互动网络。 */
export type ProfileCitationNetwork = {
  totalPeers: number
  totalInteractions: number
  peers: ProfileCitationPeer[]
}

/** 个人引用关系网络缓存键，按用户隔离。 */
export const profileCitationNetworkKey = (userUuid: string) => ['profiles', userUuid, 'citation-network'] as const

/** 读取个人主页作者与其他用户之间的跨图引用互动网络。 */
export function readProfileCitationNetwork(userUuid: string, signal?: AbortSignal): Promise<ProfileCitationNetwork> {
  return getAPI('/api/commands/profiles/citation-network/getInfo', { userUuid }, { signal })
}

/** 读取当前账户；真实服务无有效会话时应返回 10002，开发模拟固定为已登录账号。 */
export async function readSession(signal?: AbortSignal): Promise<SessionView | null> {
  try { return await getAPI('/api/commands/auth/session', {}, { signal }) }
  catch (error) {
    if (error instanceof BusinessRequestError && error.code === API_ERROR_CODES.unauthenticated) { clearAuthToken(); return null }
    throw error
  }
}

export type ProfileGraphPage = { items: GraphView[]; total: number; hasMore: boolean }

export const profileTabKeys = {
  highlights: (userUuid: string) => ['profiles', userUuid, 'highlights'] as const,
  expressions: (userUuid: string, keyword = '', sort: ExpressionSort = 'latest') => ['profiles', userUuid, 'expressions', keyword.trim(), sort] as const,
  problems: (userUuid: string, keyword = '', sort: ProblemFeedSort = 'recent') => ['profiles', userUuid, 'problems', keyword.trim(), sort] as const,
  actions: (userUuid: string, keyword = '') => ['profiles', userUuid, 'actions', keyword.trim()] as const,
  graphs: (userUuid: string, keyword = '', sort: GraphSort = 'activity') => ['profiles', userUuid, 'graphs', keyword.trim(), sort] as const,
}

export function readProfileInfo(userUuid: string, signal?: AbortSignal): Promise<UserProfile> {
  return getAPI('/api/commands/profiles/getInfo', { userUuid }, { signal })
}

export function readProfileProblems(
  userUuid: string,
  signal?: AbortSignal,
  options?: { keyword?: string; sort?: ProblemFeedSort; page?: number; pageSize?: number },
): Promise<ProblemPage> {
  const query: Record<string, string | number | undefined> = {
    userUuid,
    page: options?.page ?? 1,
    pageSize: options?.pageSize ?? 20,
  }
  const keyword = options?.keyword?.trim()
  if (keyword) query.keyword = keyword
  if (options?.sort) query.sort = options.sort
  return getAPI('/api/commands/profiles/problem/getList', query, { signal })
}

export function readProfileGraphs(
  userUuid: string,
  pageSize: number,
  signal?: AbortSignal,
  options?: { keyword?: string; sort?: GraphSort; page?: number },
): Promise<ProfileGraphPage> {
  const query: Record<string, string | number | undefined> = {
    userUuid,
    page: options?.page ?? 1,
    pageSize,
  }
  const keyword = options?.keyword?.trim()
  if (keyword) query.keyword = keyword
  if (options?.sort) query.sort = options.sort
  return getAPI('/api/commands/profiles/graph/getList', query, { signal })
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

/** 发现页用户条目：聚焦表达数、行动数、累计被引用次数与代表性高被引表达。 */
export type DiscoveryUser = UserProfile & {
  citationCount: number
  expressionCount: number
  actionCount: number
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
  graph: (limit = 30) => ['feed', 'user-graph', limit] as const,
}

/** 发现页全站用户图谱中的单个公开作者节点。 */
export type FeedUserGraphNode = {
  uuid: string
  name: string
  avatar: string
  bio?: string
  citationCount: number
  expressionCount: number
  topExpressionTitle?: string
  topExpressionGraphTitle?: string
}

/** 发现页全站用户图谱中两位作者之间的跨图引用互动边。 */
export type FeedUserGraphEdge = {
  fromUserUuid: string
  toUserUuid: string
  interactionCount: number
}

/** 发现页全站用户引用图谱响应。 */
export type FeedUserGraph = {
  totalUsers: number
  totalCitations: number
  nodes: FeedUserGraphNode[]
  edges: FeedUserGraphEdge[]
}

/** 读取发现页高被引用户目录，支持昵称或简介搜索及被引用数／最近活跃／最新加入排序。 */
export function readDiscoveryUsers(
  page: number,
  options?: { keyword?: string; sort?: DiscoveryUserSort; signal?: AbortSignal },
): Promise<DiscoveryUserPage> {
  const query: Record<string, string | number> = { page, pageSize: 20, sort: options?.sort ?? 'citations' }
  const keyword = options?.keyword?.trim()
  if (keyword) query.keyword = keyword
  return getAPI<DiscoveryUserPage>('/api/commands/feed/user/getList', query, { signal: options?.signal })
}

/** 读取发现页全站用户引用星图（按被他人引用次数排序，并包含作者间跨图互引连线）。 */
export function readFeedUserGraph(limit = 30, signal?: AbortSignal): Promise<FeedUserGraph> {
  return getAPI<FeedUserGraph>('/api/commands/feed/user-graph/getInfo', { limit }, { signal })
}
