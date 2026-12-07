import type { CitationStance } from '../model/types'
import type { ActionReference } from './references'
import type { UserProfile } from '../../profile/model/types'

function matchesCitationPeopleWithMap(reference: ActionReference, usersById: ReadonlyMap<string, UserProfile>, keyword: string): boolean {
  if (!keyword) return true
  const names = [
    reference.source.author?.name,
    reference.target.author?.name,
    usersById.get(reference.source.authorUuid)?.name,
    usersById.get(reference.target.authorUuid)?.name,
  ]
  return names.some((name) => name?.toLocaleLowerCase().includes(keyword))
}

/** 引用列表按人筛选：关键词匹配引用人、被引用人或同名的参与者。 */
export function matchesCitationPeople(reference: ActionReference, users: UserProfile[], query: string): boolean {
  const keyword = query.trim().toLocaleLowerCase()
  if (!keyword) return true
  return matchesCitationPeopleWithMap(reference, new Map(users.map((user) => [user.uuid, user])), keyword)
}

/** 统一按引用关系、态度和双方昵称筛选，避免在列表循环中重复构建用户索引表。 */
export function filterCitations(
  references: ActionReference[],
  users: UserProfile[],
  options?: { stance?: CitationStance | ''; query?: string },
): ActionReference[] {
  const stance = options?.stance ?? ''
  const keyword = options?.query?.trim().toLocaleLowerCase() ?? ''
  const usersById = keyword ? new Map(users.map((user) => [user.uuid, user])) : new Map<string, UserProfile>()
  return references.filter((reference) => (
    reference.isCitation
    && (!stance || reference.stance === stance)
    && matchesCitationPeopleWithMap(reference, usersById, keyword)
  ))
}
