import { getGraphActivity } from '../../../entities/graph/lib/activity'
import type { GraphActivity, Graph } from '../../../entities/graph/model/types'
import type { ActionNode } from '../../../entities/expression/model/node-types'
import { rankSearchFields } from '../../../shared/lib/search'

/** Searches every public graph by name or introduction, ordered by match tier then real activity or creation. */
export function searchPublicGraphs(graphs: Graph[], actions: ActionNode[], keyword: string): GraphActivity[] {
  const query = keyword.trim()
  if (!query) return []
  return graphs
    .map((graph) => ({ graph, rank: rankSearchFields([graph.title], [graph.description ?? ''], query) }))
    .filter(({ rank }) => rank !== -1)
    .map(({ graph, rank }) => ({ activity: getGraphActivity(graph, actions), rank }))
    .sort((left, right) => left.rank - right.rank
      || Date.parse(right.activity.lastActionAt ?? right.activity.graph.createdAt) - Date.parse(left.activity.lastActionAt ?? left.activity.graph.createdAt)
      || left.activity.graph.uuid.localeCompare(right.activity.graph.uuid))
    .map(({ activity }) => activity)
}
