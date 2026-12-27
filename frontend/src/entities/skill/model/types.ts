/** 用户个人 Skill 清单中的最新版条目。 */
export type UserSkillView = {
  uuid: string
  userUuid: string
  name: string
  summary: string
  content?: string
  version: number
  usageCount: number
  createdAt: string
  updatedAt: string
}

/** 行动详情中展示的轻量 Skill 引用；原 Skill 删除后保留名称兜底。 */
export type ActionSkillRef = {
  skillUuid: string
  name: string
  summary?: string
  removed?: boolean
}
