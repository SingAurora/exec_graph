import { getAPI, postAPI } from '../../../shared/api/client'
import type { UserSkillView } from '../model/types'

export const skillKeys = {
  all: ['skills'] as const,
  profileList: (userUuid: string) => ['skills', 'profile', userUuid] as const,
  detail: (skillUuid: string) => ['skills', 'detail', skillUuid] as const,
}

/** 读取指定用户的公开个人 Skill 清单（仅返回最新版摘要与关联行动数）。 */
export async function readProfileSkills(userUuid: string, signal?: AbortSignal): Promise<UserSkillView[]> {
  const data = await getAPI<{ items: UserSkillView[] }>('/api/commands/profiles/skill/getList', { userUuid }, { signal })
  return data.items ?? []
}

/** 读取单条个人 Skill 的完整详情（含最新正文内容）。 */
export function readSkillDetail(skillUuid: string, signal?: AbortSignal): Promise<UserSkillView> {
  return getAPI<UserSkillView>('/api/commands/skills/getInfo', { skillUuid }, { signal })
}

/** 软删除当前用户的一条个人 Skill（历史行动保留名称兜底）。 */
export function deleteUserSkill(skillUuid: string): Promise<{ deleted: boolean }> {
  return postAPI<{ deleted: boolean }, { skillUuid: string }>('/api/commands/skills/delete', { skillUuid })
}
