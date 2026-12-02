import type { Graph } from '../model/types'
import { rankSearchFields } from '../../../shared/lib/search'

/** 按图名称与简介进行多词字面搜索（不含用户与节点内容），名称命中优先，同级保留原顺序。 */
export function searchGraphs(candidates: Graph[], query: string): Graph[] {
  if (!query.trim()) return candidates
  const ranked: Array<{ graph: Graph; rank: number; order: number }> = []
  for (const [order, graph] of candidates.entries()) {
    const rank = rankSearchFields([graph.title], [graph.description ?? ''], query)
    if (rank !== -1) ranked.push({ graph, rank, order })
  }
  return ranked.sort((a, b) => a.rank - b.rank || a.order - b.order).map(({ graph }) => graph)
}
