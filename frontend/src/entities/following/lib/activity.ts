import type { ActionNode } from '../../action/model/types'
import { getPublishedExpressions } from '../../action/lib/published'
import { sortActionsNewestFirst } from '../../action/lib/expressions'
import type { Graph } from '../../graph/model/types'
import type { FollowedSources } from '../model/types'

/** A public graph becomes followable only after its first published action. */
export function canFollowGraph(id: string, graphs: Graph[], actions: ActionNode[]): boolean {
  return graphs.some((graph) => graph.uuid === id) && actions.some((node) => node.graphUuid === id)
}

/** Unions subscriptions without duplicating nodes or arrows; keeps citation context in full context. */
export function getFollowedActivity(actions: ActionNode[], sources: FollowedSources) {
  const graphs = new Set(sources.graphUuids)
  const users = new Set(sources.userUuids)
  const followedActions = actions.filter((node) => graphs.has(node.graphUuid) || users.has(node.authorUuid))
  const includedIds = new Set(followedActions.map((node) => node.uuid))
  return {
    actions: sortActionsNewestFirst(followedActions),
    expressions: getPublishedExpressions(actions).filter((node) => includedIds.has(node.uuid))
      .sort((a, b) => expressionUpdatedAt(b) - expressionUpdatedAt(a) || b.number - a.number),
  }
}

function expressionUpdatedAt(node: ActionNode): number {
  return Math.max(Date.parse(node.createdAt) || 0, Date.parse(node.expressionSupplement?.createdAt ?? '') || 0)
}
