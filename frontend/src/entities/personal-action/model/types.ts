import type { ActionSkillRef } from '../../skill/model/types'

/** 个人行动库中行动附带的图片项。 */
export type PersonalActionImage = {
  assetUuid?: string
  url: string
  alt: string
}

/** 行动被哪些公开表达引用为依据的摘要。 */
export type LinkedExpressionSummary = {
  uuid: string
  graphUuid: string
  graphTitle: string
  title: string
  createdAt: string
}

/** 行动作者摘要。 */
export type PersonalActionAuthor = {
  uuid: string
  name: string
  avatar: string
}

/** 个人行动库的单条行动记录（独立于行动图，可跨图复用）。 */
export type PersonalActionView = {
  uuid: string
  authorUuid: string
  author?: PersonalActionAuthor
  title: string
  markdown: string
  images: PersonalActionImage[]
  skills?: ActionSkillRef[]
  expressionCount: number
  linkedExpressions?: LinkedExpressionSummary[]
  version: number
  createdAt: string
  updatedAt: string
}

/** 分页个人行动库响应。 */
export type PersonalActionPage = {
  items: PersonalActionView[]
  page: number
  pageSize: number
  total: number
  hasMore: boolean
}

export type PersonalActionImageInput = {
  assetUuid?: string
  externalUrl?: string
  altText?: string
}

export type CreatePersonalActionInput = {
  title: string
  markdown: string
  images?: PersonalActionImageInput[]
}

export type UpdatePersonalActionInput = {
  actionUuid: string
  title: string
  markdown: string
  version: number
  images?: PersonalActionImageInput[]
}
