import { useQueryClient, type QueryClient } from '@tanstack/react-query'
import { useEffect, useLayoutEffect, useRef } from 'react'

/** 一级页面切换时保留已加载内容；写入成功后由 mutation 主动失效。 */
export const firstLevelPageCache = { staleTime: Infinity } as const

/** 一级页面共用缓存失效：发现、关注、个人主页。二级页面保持自己的读取策略。 */
export function invalidateFirstLevelPages(client: QueryClient) {
  void client.invalidateQueries({ queryKey: ['feed'] })
  void client.invalidateQueries({ queryKey: ['following'] })
  void client.invalidateQueries({ queryKey: ['profiles'] })
}

export type ActivationRefreshState = {
  hasBeenActive: boolean
  wasActive: boolean
}

/** 计算页面激活变化后是否需要刷新：仅在曾经激活、离开并再次激活时刷新，首次进入由懒加载直接请求。 */
export function stepActivationRefresh(state: ActivationRefreshState, active: boolean): {
  state: ActivationRefreshState
  shouldRefresh: boolean
} {
  if (active && !state.wasActive) {
    return {
      state: { hasBeenActive: true, wasActive: true },
      shouldRefresh: state.hasBeenActive,
    }
  }
  return {
    state: { hasBeenActive: state.hasBeenActive || active, wasActive: active },
    shouldRefresh: false,
  }
}

/**
 * 离开保活页面再切回时触发缓存失效，只刷新当前活跃查询；同页子 Tab 仍复用 firstLevelPageCache 不重请。
 * 必须放在同组件所有 useQuery / useInfiniteQuery 之后调用，确保 observer.setOptions 先将 enabled 切回 true。
 */
export function useRefreshOnActivate(active: boolean, onReactivate: (client: QueryClient) => void) {
  const client = useQueryClient()
  const stateRef = useRef<ActivationRefreshState>({ hasBeenActive: active, wasActive: active })
  const callbackRef = useRef(onReactivate)

  useLayoutEffect(() => {
    callbackRef.current = onReactivate
  })

  useEffect(() => {
    const next = stepActivationRefresh(stateRef.current, active)
    stateRef.current = next.state
    if (next.shouldRefresh) callbackRef.current(client)
  }, [active, client])
}
