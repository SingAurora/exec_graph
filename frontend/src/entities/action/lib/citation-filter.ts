import type { ActionReference } from './references'
import type { UserProfile } from '../../profile/model/types'

/** 引用列表按人筛选：关键词匹配引用人、被引用人或同名的参与者。 */
export function matchesCitationPeople(reference: ActionReference, users: UserProfile[], query: string): boolean {
  const keyword = query.trim().toLocaleLowerCase()
  if (!keyword) return true
  const byId = new Map(users.map((user) => [user.uuid, user]))
  const names = [
    reference.source.author?.name,
    reference.target.author?.name,
    byId.get(reference.source.authorUuid)?.name,
    byId.get(reference.target.authorUuid)?.name,
  ]
  return names.some((name) => name?.toLocaleLowerCase().includes(keyword))
}
