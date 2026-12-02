import type { ActionDocumentMode, ActionNode, CitationStance } from '../../../entities/action/model/types'
import { sortActionsNewestFirst } from '../../../entities/action/lib/expressions'
import { getPublishedExpressions } from '../../../entities/action/lib/published'
import { getActionReferences, type ActionReference } from '../../../entities/action/lib/references'
import { searchActions, searchCitationReferences, searchExpressions } from '../../../entities/action/lib/search'
import type { UserProfile } from '../../../entities/profile/model/types'
import { rankSearchFields } from '../../../shared/lib/search'

/** 仅搜索当前图内的表达或行动，复用全站统一字段口径并可按节点作者筛选。 */
export function searchGraphDocuments(actions: ActionNode[], graphUuid: string, query: string, mode: ActionDocumentMode, authorUuid?: string): ActionNode[] {
  const keyword = query.trim()
  if (!keyword && !authorUuid) return []
  const graphActions = actions.filter((node) => node.graphUuid === graphUuid)
  const pool = mode === 'expression' ? getPublishedExpressions(graphActions) : sortActionsNewestFirst(graphActions)
  const scoped = authorUuid ? pool.filter((node) => node.authorUuid === authorUuid) : pool
  if (!keyword) return scoped
  return mode === 'expression'
    ? searchExpressions(scoped, graphActions, keyword)
    : searchActions(scoped, keyword)
}

/** 仅搜索当前图内的引用关系，支持关键词、引用态度与引用发起者筛选。 */
export function searchGraphCitations(actions: ActionNode[], graphUuid: string, query: string, stance?: CitationStance, authorUuid?: string): ActionReference[] {
  const keyword = query.trim()
  if (!keyword && !stance && !authorUuid) return []
  const graphActions = actions.filter((node) => node.graphUuid === graphUuid)
  const scoped = authorUuid
    ? getActionReferences(graphActions).filter((reference) => reference.target.authorUuid === authorUuid)
    : getActionReferences(graphActions)
  return searchCitationReferences(scoped, keyword, stance)
}

/** Searches participant nicknames, excluding people without an action in the current graph. */
export function searchGraphParticipants(actions: ActionNode[], users: UserProfile[], graphUuid: string, query: string): UserProfile[] {
  const keyword = query.trim()
  if (!keyword) return []
  const participantUuids = new Set(actions.filter((node) => node.graphUuid === graphUuid).map((node) => node.authorUuid))
  const seen = new Set<string>()
  return users.filter((user) => {
    if (!participantUuids.has(user.uuid) || seen.has(user.uuid)) return false
    seen.add(user.uuid)
    return true
  }).map((user) => ({ user, rank: rankSearchFields([user.name], [], keyword) }))
    .filter(({ rank }) => rank !== -1).sort((a, b) => a.rank - b.rank).map(({ user }) => user)
}
