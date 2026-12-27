import { Suspense, lazy, useEffect, useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { followingKeys, readFollowing } from '../entities/following/api/following'
import type { FollowedSources } from '../entities/following/model/types'
import { profileStatsKey, readProfileStats, type AccountProfile, type ProfileStats } from '../entities/profile/api/profiles'
import { useAuthStore } from '../features/auth/model/auth-store'
import { isAppView, isAuthView } from '../shared/lib/navigation'
import { ListSkeleton } from '../shared/ui/ListSkeleton'
import { NotFoundScreen } from './NotFoundScreen'

const AuthScreen = lazy(() => import('../widgets/auth/AuthScreen').then((module) => ({ default: module.AuthScreen })))
const AppContent = lazy(() => import('./AppContent').then((module) => ({ default: module.AppContent })))
const GuestApp = lazy(() => import('./GuestApp').then((module) => ({ default: module.GuestApp })))

const emptyProfileStats: ProfileStats = { actions: 0, expressions: 0, citations: 0 }
const emptySources: FollowedSources = { userUuids: [], graphUuids: [], problemUuids: [], users: [] }

function AuthLoading() {
  return (
    <main className="mx-auto w-[min(1360px,calc(100%-72px))] pt-[30px] max-[1000px]:w-[min(960px,calc(100%-48px))] max-[768px]:w-full max-[768px]:px-4 max-[768px]:pt-4">
      <div className="pt-6"><ListSkeleton rows={5} /></div>
    </main>
  )
}

/** 应用的数据入口：认证状态由 Zustand 提供，业务数据由 Query 提供。 */
export function App() {
  const status = useAuthStore((state) => state.status)
  const user = useAuthStore((state) => state.user)
  const authError = useAuthStore((state) => state.error)
  const bootstrap = useAuthStore((state) => state.bootstrap)
  const retryAuth = useAuthStore((state) => state.retry)
  const logout = useAuthStore((state) => state.logout)
  const client = useQueryClient()
  const [hash, setHash] = useState(() => window.location.hash)

  useEffect(() => {
    void bootstrap()
  }, [bootstrap])
  useEffect(() => {
    const sync = () => setHash(window.location.hash)
    window.addEventListener('hashchange', sync)
    return () => window.removeEventListener('hashchange', sync)
  }, [])

  const previousUserId = useRef(user?.uuid ?? null)
  useEffect(() => {
    const current = user?.uuid ?? null
    if (previousUserId.current === current) return
    previousUserId.current = current
    void client.cancelQueries()
    client.removeQueries()
  }, [client, user?.uuid])

  const rawView = hash.slice(1).split('?')[0]
  const signedIn = Boolean(user)
  const scope = user?.uuid ?? 'public'
  const following = useQuery({ queryKey: followingKeys.sources(scope), queryFn: ({ signal }) => readFollowing(signal), enabled: signedIn })
  const profileStats = useQuery({ queryKey: profileStatsKey(user?.uuid ?? ''), queryFn: ({ signal }) => readProfileStats(user!.uuid, signal), enabled: signedIn })
  const sources = following.data ?? emptySources
  const accountProfileStats = profileStats.data
  const accountError = following.error ?? profileStats.error
  const accountRetry = () => { if (signedIn) { void following.refetch(); void profileStats.refetch() } }
  const authView = isAuthView(rawView) ? rawView : 'login'
  const knownRoute = rawView === '' || isAppView(rawView) || isAuthView(rawView)

  useEffect(() => {
    if (status === 'signed-in' && isAuthView(rawView)) window.location.hash = 'my'
  }, [rawView, status])
  const exit = async () => {
    await logout()
    window.location.hash = 'login'
  }

  if (!knownRoute) return <NotFoundScreen />

  const renderSignedIn = (profile: AccountProfile) => (
    <Suspense fallback={<AuthLoading />}>
      <AppContent
        key={profile.uuid}
        onLogout={exit}
        profile={profile}
        sources={sources}
        profileStats={accountProfileStats ?? emptyProfileStats}
      />
      {accountError && (
        <div className="fixed bottom-6 left-1/2 z-40 flex -translate-x-1/2 items-center gap-3 rounded-lg border border-line bg-surface px-4 py-3 text-sm text-copy">
          <span>{accountError.message}</span>
          <button className="text-button" type="button" onClick={accountRetry}>重试</button>
        </div>
      )}
    </Suspense>
  )

  switch (status) {
    case 'error':
      return (
        <main className="grid min-h-dvh place-content-center gap-4 bg-paper p-8 text-center text-sm text-copy">
          <p>{authError ?? '无法读取登录状态，请重试'}</p>
          <button className="quiet-button" type="button" onClick={() => { void retryAuth() }}>重试</button>
        </main>
      )
    case 'booting':
      return <AuthLoading />
    case 'signed-out':
      if (isAuthView(rawView)) {
        return (
          <Suspense fallback={<AuthLoading />}>
            <AuthScreen key={authView} view={authView} />
          </Suspense>
        )
      }
      return (
        <Suspense fallback={<AuthLoading />}>
          <GuestApp remoteFeed />
        </Suspense>
      )
    case 'signed-in':
      if (!user) return <AuthLoading />
      return renderSignedIn(user)
  }
}
