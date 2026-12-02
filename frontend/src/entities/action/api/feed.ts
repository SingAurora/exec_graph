import { getAPI } from '../../../shared/api/client'
import type { CitationStance } from '../model/types'
import type { ExpressionSort } from '../ui/ExpressionSortFilter'
import { actionFromView, type ActionContextNode, type VersionedAction } from './context'
import type { GraphView } from '../../graph/api/graphs'

export type FeedKind = 'expressions' | 'citations'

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

/** 首页内容流缓存键；按栏目、搜索关键词、引用态度与表达排序隔离缓存。 */
export const feedKeys = {
  feed: (kind: FeedKind, keyword = '', stance: CitationStance | '' = '', sort: ExpressionSort = 'recent') => ['feed', kind, keyword.trim(), stance, sort] as const,
}

/** 读取表达或引用内容流；服务端负责关键词、态度过滤、高被引排序与祖先子图裁剪。 */
export async function readFeed(
  kind: FeedKind,
  page: number,
  options?: { keyword?: string; stance?: CitationStance; sort?: ExpressionSort; signal?: AbortSignal },
): Promise<FeedView> {
  const path = kind === 'citations' ? '/api/commands/feed/citation/getList' : '/api/commands/feed/expression/getList'
  const query: Record<string, string | number> = { page, pageSize: 20 }
  const keyword = options?.keyword?.trim()
  if (keyword) query.keyword = keyword
  if (kind === 'citations' && options?.stance) query.stance = options.stance
  if (kind === 'expressions' && options?.sort === 'citations') query.sort = 'citations'
  const data = await getAPI<FeedResponse>(path, query, { signal: options?.signal })
  return { ...data, items: (data.items ?? []).map(actionFromView), actions: data.actions.map(actionFromView) }
}
