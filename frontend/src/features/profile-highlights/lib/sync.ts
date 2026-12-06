import type { QueryClient } from '@tanstack/react-query'
import { profileTabKeys, type AccountProfile } from '../../../entities/profile/api/profiles'
import type { UserProfile } from '../../../entities/profile/model/types'
import { useAuthStore } from '../../auth/model/auth-store'

/** 更新本地登录状态并同步个人主页资料与精选表达列表缓存。 */
export function syncProfileHighlightsCache(queryClient: QueryClient, user: AccountProfile) {
  useAuthStore.getState().setUser(user)
  queryClient.setQueryData<UserProfile>(['profiles', user.uuid, 'info'], (current) => (
    current ? { ...current, highlights: user.highlights } : current
  ))
  void queryClient.invalidateQueries({ queryKey: ['profiles', user.uuid, 'info'] })
  void queryClient.invalidateQueries({ queryKey: profileTabKeys.highlights(user.uuid) })
}
