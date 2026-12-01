import { getAPI } from '../../../shared/api/client'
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

/** 首页内容流缓存键；不同 tab 和页码互不覆盖。 */
export const feedKeys = {
  feed: (kind: FeedKind) => ['feed', kind] as const,
}

/** 读取表达内容流；服务端负责分页和祖先子图。 */
export async function readFeed(kind: FeedKind, page: number, signal?: AbortSignal): Promise<FeedView> {
  const path = kind === 'citations' ? '/api/commands/feed/citation/getList' : '/api/commands/feed/expression/getList'
  const data = await getAPI<FeedResponse>(path, { page, pageSize: 20 }, { signal })
  return { ...data, items: (data.items ?? []).map(actionFromView), actions: data.actions.map(actionFromView) }
}
