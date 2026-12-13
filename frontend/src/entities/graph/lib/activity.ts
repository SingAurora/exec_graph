import { sortActionsNewestFirst } from '../../expression/lib/expressions'
import { getPublishedExpressions } from '../../expression/lib/published'
import type { ActionNode } from '../../expression/model/node-types'
import type { Graph, GraphActivity } from '../model/types'

/** Uses actual published contributions instead of the obsolete participant list. */
export function hasUserContributed(graphUuid: string, userUuid: string, actions: ActionNode[]): boolean {
  return actions.some((node) => node.graphUuid === graphUuid && node.authorUuid === userUuid)
}

/** Summarizes public actions and nonempty expressions at current route endpoints. */
export function getGraphActivity(graph: Graph, actions: ActionNode[]): GraphActivity {
  const nodes = actions.filter((node) => node.graphUuid === graph.uuid)
  return {
    graph,
    problemCount: graph.problemCount ?? 0,
    expressionCount: graph.expressionCount ?? getPublishedExpressions(nodes).length,
    participantCount: graph.participantCount ?? new Set(nodes.map((node) => node.authorUuid)).size,
    lastActionAt: graph.lastActionAt ?? sortActionsNewestFirst(nodes)[0]?.createdAt,
  }
}

/** Lists graphs with published actions by their latest action, independent of metadata edits. */
export function getActiveGraphActivities(graphs: Graph[], actions: ActionNode[]): GraphActivity[] {
  const byGraph = new Map<string, ActionNode[]>()
  for (const action of actions) {
    const nodes = byGraph.get(action.graphUuid) ?? []
    nodes.push(action)
    byGraph.set(action.graphUuid, nodes)
  }
  return graphs.filter((graph) => byGraph.has(graph.uuid))
    .map((graph) => getGraphActivity(graph, byGraph.get(graph.uuid)!))
    .sort((a, b) => Date.parse(b.lastActionAt!) - Date.parse(a.lastActionAt!) || a.graph.uuid.localeCompare(b.graph.uuid))
}
