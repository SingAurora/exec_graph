import { getAPI } from '../../../shared/api/client'
import type { ExpressionSort } from '../ui/ExpressionSortFilter'
import { actionFromView, type ActionContextNode, type VersionedAction } from './context'
import type { GraphView } from '../../graph/api/graphs'

export type FeedKind = 'expressions'

/** 服务端内容流的一页；actions 已经包含本页计算继承和来源所需的祖先节点。 */
export type FeedView = {
  items: VersionedAction[]
  actions: VersionedAction[]
  graphs: GraphView[]
  total: number
  hasMore: boolean
}

type FeedResponse = {
  items?: ActionContextNode[]
  actions: ActionContextNode[]
  graphs: GraphView[]
  total: number
  hasMore: boolean
}

/** 首页表达流缓存键；按栏目、搜索关键词与表达排序隔离缓存。 */
export const feedKeys = {
  feed: (kind: FeedKind, keyword = '', sort: ExpressionSort = 'citations') => ['feed', kind, keyword.trim(), sort] as const,
}

/** 读取表达内容流；服务端负责关键词过滤、高被引排序与祖先子图裁剪。 */
export async function readFeed(
  kind: FeedKind,
  page: number,
  options?: { keyword?: string; sort?: ExpressionSort; signal?: AbortSignal },
): Promise<FeedView> {
  const query: Record<string, string | number> = { page, pageSize: 20 }
  const keyword = options?.keyword?.trim()
  if (keyword) query.keyword = keyword
  if (kind === 'expressions' && options?.sort === 'citations') query.sort = 'citations'
  const data = await getAPI<FeedResponse>('/api/commands/feed/expression/getList', query, { signal: options?.signal })
  return { ...data, items: (data.items ?? []).map(actionFromView), actions: data.actions.map(actionFromView) }
}
