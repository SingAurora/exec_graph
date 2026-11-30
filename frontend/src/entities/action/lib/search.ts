import { getActionExpression } from './expressions'
import type { ActionNode } from '../model/types'
import type { UserProfile } from '../../profile/model/types'
import { getMarkdownSummary } from '../../../shared/lib/markdownSummary'
import { findSearchMatch } from '../../../shared/lib/search'

function matches(query: string, ...fields: string[]): boolean {
  return !query.trim() || fields.some((field) => findSearchMatch(field, query) !== -1)
}

/** Filters current expressions by content, latest action and authors, preserving publication order. */
export function searchExpressions(candidates: ActionNode[], actions: ActionNode[], users: UserProfile[], query: string): ActionNode[] {
  if (!query.trim()) return candidates
  const names = new Map(users.map((user) => [user.uuid, user.name]))
  return candidates.filter((node) => {
    const context = actions.filter((action) => action.graphUuid === node.graphUuid)
    const expression = getActionExpression(context, node.uuid)
    const sourceAuthor = expression.sourceNode?.expressionSupplement?.authorUuid ?? expression.sourceNode?.authorUuid
    return matches(query, node.expressionTitle ?? '', getMarkdownSummary(expression.markdown), names.get(node.authorUuid) ?? '', names.get(sourceAuthor ?? '') ?? '')
  })
}

/** Searches supplied actions by title, factual document and author, excluding dialogue and expressions. */
export function searchActions(candidates: ActionNode[], users: UserProfile[], query: string): ActionNode[] {
  if (!query.trim()) return candidates
  const names = new Map(users.map((user) => [user.uuid, user.name]))
  return candidates.filter((node) => matches(query, getMarkdownSummary(node.objectiveMarkdown ?? node.markdown), names.get(node.authorUuid) ?? ''))
}
