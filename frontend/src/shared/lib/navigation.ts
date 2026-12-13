import { useCallback, useEffect, useState } from 'react'

const appViews = ['home', 'following', 'publish', 'my', 'settings', 'graph', 'problem', 'action', 'action-create', 'action-edit', 'expression-compose', 'action-archive', 'profile', 'graph-search'] as const
const authViews = ['login', 'register', 'forgot'] as const

/** Supported hash-route names, inferred from the runtime allowlist. */
export type AppView = typeof appViews[number]

/** Supported standalone authentication screens. */
export type AuthView = typeof authViews[number]

/** Checks a hash view against the supported application routes. */
export function isAppView(value: string): value is AppView {
  return appViews.includes(value as AppView)
}

/** Checks a standalone authentication view against its runtime allowlist. */
export function isAuthView(value: string): value is AuthView {
  return authViews.includes(value as AuthView)
}

const silentHashListeners = new Set<(nextHash: string) => void>()

/** 静默更新 URL hash（不新增浏览器历史、不触发 hashchange），并同步通知应用导航状态，用于图内切换详情时保持返回目标精确。 */
export function replaceHashSilently(nextHash: string): void {
  const normalized = nextHash.replace(/^#/, '')
  if (typeof window !== 'undefined') {
    window.history.replaceState(null, '', '#' + normalized)
  }
  for (const listener of silentHashListeners) {
    listener(normalized)
  }
}

/** 订阅静默 hash 替换事件，供顶层路由状态保持 currentHash 与地址栏一致。 */
export function subscribeSilentHashReplace(listener: (nextHash: string) => void): () => void {
  silentHashListeners.add(listener)
  return () => {
    silentHashListeners.delete(listener)
  }
}

/** Tracks valid hash-route names and falls back without rewriting an unknown URL. */
export function useHashRoute<T extends string>(fallback: T, isRoute: (value: string) => value is T) {
  const readRoute = useCallback(() => {
    const value = window.location.hash.slice(1).split('?')[0]
    return isRoute(value) ? value : fallback
  }, [fallback, isRoute])
  const [route, setRoute] = useState<T>(readRoute)

  useEffect(() => {
    const handleHashChange = () => setRoute(readRoute())
    window.addEventListener('hashchange', handleHashChange)
    return () => window.removeEventListener('hashchange', handleHashChange)
  }, [readRoute])

  const navigate = (nextRoute: T) => { window.location.hash = nextRoute }
  return [route, navigate] as const
}
