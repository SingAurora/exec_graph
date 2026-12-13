import { getAPI, postAPI } from '../../../shared/api/client'
import type { PersonalActionSort } from '../ui/ActionSortFilter'
import type {
  CreatePersonalActionInput,
  PersonalActionPage,
  PersonalActionView,
  UpdatePersonalActionInput,
} from '../model/types'

export const personalActionKeys = {
  all: ['personal-actions'] as const,
  detail: (actionUuid: string) => ['personal-actions', 'detail', actionUuid] as const,
  profileList: (userUuid: string, keyword = '', sort: PersonalActionSort = 'latest') =>
    ['personal-actions', 'profile', userUuid, keyword.trim(), sort] as const,
}

/** 读取指定用户的公开个人行动库（服务端关键词检索、排序与分页）。 */
export function readProfilePersonalActions(
  userUuid: string,
  options?: { keyword?: string; sort?: PersonalActionSort; page?: number; pageSize?: number; signal?: AbortSignal },
): Promise<PersonalActionPage> {
  const query: Record<string, string | number> = {
    userUuid,
    page: options?.page ?? 1,
    pageSize: options?.pageSize ?? 20,
  }
  const keyword = options?.keyword?.trim()
  if (keyword) query.keyword = keyword
  if (options?.sort) query.sort = options.sort
  return getAPI<PersonalActionPage>('/api/commands/profiles/action/getList', query, { signal: options?.signal })
}

/** 读取单条公开行动及其关联的表达摘要。 */
export function readPersonalAction(actionUuid: string, signal?: AbortSignal): Promise<PersonalActionView> {
  return getAPI<PersonalActionView>('/api/commands/actions/getInfo', { actionUuid }, { signal })
}

/** 新建个人行动，无需绑定图。 */
export function createPersonalAction(input: CreatePersonalActionInput): Promise<PersonalActionView> {
  return postAPI<PersonalActionView, CreatePersonalActionInput>('/api/commands/actions/create', input)
}

/** 修改本人行动内容。 */
export function updatePersonalAction(input: UpdatePersonalActionInput): Promise<PersonalActionView> {
  return postAPI<PersonalActionView, UpdatePersonalActionInput>('/api/commands/actions/update', input)
}

/** 逻辑删除本人行动，不影响已发布的表达。 */
export function deletePersonalAction(actionUuid: string): Promise<{ deleted: boolean }> {
  return postAPI<{ deleted: boolean }, { actionUuid: string }>('/api/commands/actions/delete', { actionUuid })
}
