import { useLayoutEffect, useRef, useState } from 'react'
import {
  getCurrentRouteTitle,
  isAppView,
  isAuthView,
  setCurrentRouteTitle,
  subscribeRouteTitle,
  subscribeSilentHashReplace,
  type AppView,
} from '../../shared/lib/navigation'
import { getNavigationPositionKey } from './navigation-position'
import {
  getBackLabel,
  resolveBackTarget,
  transitionNavigationStack,
  type NavigationEntry,
} from './navigation-stack'

function readHash(defaultHash: string) {
  return window.location.hash.slice(1) || defaultHash
}
function viewOf(hash: string) {
  return hash.split('?')[0]
}

/** 以 URL 的 # 后内容管理前端路由，维护防循环折叠的应用内返回栈、页面标题和滚动位置。 */
export function useAppNavigation(currentUserUuid: string, defaultHash: 'my' | 'home' = 'my') {
  const [hash, setHash] = useState(() => readHash(defaultHash))
  const [revision, setRevision] = useState(0)
  const [backStack, setBackStack] = useState<NavigationEntry[]>([])
  // state 驱动画面更新；ref 让事件回调拿到最新地址与标题，并保存不需要直接渲染的阅读记录。
  const currentHash = useRef(hash)
  const currentTitle = useRef(getCurrentRouteTitle())
  const backStackRef = useRef<NavigationEntry[]>(backStack)
  const pendingPopRef = useRef(false)
  const positions = useRef(new Map<string, number>())

  useLayoutEffect(() => {
    const unsubscribeSilent = subscribeSilentHashReplace((nextHash) => {
      currentHash.current = nextHash
    })
    const unsubscribeTitle = subscribeRouteTitle((title) => {
      currentTitle.current = title
    })
    const sync = () => {
      const next = readHash(defaultHash)
      const previous = currentHash.current
      const previousTitle = currentTitle.current
      positions.current.set(getNavigationPositionKey(previous, currentUserUuid), window.scrollY)
      const isPop = pendingPopRef.current
      pendingPopRef.current = false
      const nextStack = transitionNavigationStack(backStackRef.current, previous, next, {
        isPop,
        previousTitle,
      })
      backStackRef.current = nextStack
      setBackStack(nextStack)
      currentHash.current = next
      currentTitle.current = ''
      setCurrentRouteTitle('')
      setHash(next)
      setRevision((value) => value + 1)
    }
    // 点击 # 链接以及浏览器前进／后退都会触发；effect 退出时移除监听，避免重复注册。
    window.addEventListener('hashchange', sync)
    return () => {
      unsubscribeSilent()
      unsubscribeTitle()
      window.removeEventListener('hashchange', sync)
    }
  }, [currentUserUuid, defaultHash])

  const rawView = viewOf(hash)
  const route: AppView = isAppView(rawView) ? rawView : 'home'
  const authRoute = isAuthView(rawView) ? rawView : undefined

  useLayoutEffect(() => {
    // 图详情自行恢复各 Tab 的阅读状态，避免全局恢复再次覆盖它的定位。
    if (route === 'graph') return
    const frame = window.requestAnimationFrame(() => window.scrollTo({ top: positions.current.get(getNavigationPositionKey(hash, currentUserUuid)) ?? 0, behavior: 'instant' }))
    return () => window.cancelAnimationFrame(frame)
  }, [hash, route, currentUserUuid])

  const backEntry = resolveBackTarget(backStack, hash, currentUserUuid)
  const backLabel = getBackLabel(backEntry, currentUserUuid)
  const navigate = (next: string) => {
    window.location.hash = next
  }
  const goBack = () => {
    const target = resolveBackTarget(backStackRef.current, currentHash.current, currentUserUuid)
    pendingPopRef.current = true
    window.location.hash = target.hash
  }

  return {
    hash,
    revision,
    route,
    authRoute,
    hasBackHistory: backStack.length > 0,
    backTarget: backEntry.hash,
    backLabel,
    navigate,
    goBack,
  }
}
