import type { UserProfile } from '../../profile/model/types'

/** 用户、图与话题的显式关注关系。 */
export type FollowedSources = {
  userUuids: string[]
  graphUuids: string[]
  problemUuids: string[]
  /** 关注用户的公开资料，随关注集合返回，避免全局用户目录。 */
  users: UserProfile[]
}
