import { Compass, LogIn } from 'lucide-react'
import { Suspense, lazy, useMemo } from 'react'
import { AppBackdrop } from '../widgets/layout/AppBackdrop'
import { GuestMobileTopBar } from '../widgets/layout/MobileChrome'
import { Brand } from '../shared/ui/Brand'
import { ListSkeleton } from '../shared/ui/ListSkeleton'
import { BackButton } from '../shared/ui/navigation/BackButton'
import { SiteFooter } from '../shared/ui/SiteFooter'
import { Discovery } from '../widgets/discovery/ui/Discovery'
import { GraphDetailsAside } from '../widgets/graph-detail/ui/GraphDetailsAside'
import type { ActionDocumentMode, ActionNode } from '../entities/expression/model/node-types'
import { useAppNavigation } from './model/useAppNavigation'
import { useGraphContext } from './model/useGraphContext'

const GraphPage = lazy(() => import('../pages/GraphPage').then((module) => ({ default: module.GraphPage })))
const ProblemPage = lazy(() => import('../pages/ProblemPage').then((module) => ({ default: module.ProblemPage })))
const PersonalActionPage = lazy(() => import('../pages/PersonalActionPage').then((module) => ({ default: module.PersonalActionPage })))
const ProfilePage = lazy(() => import('../pages/ProfilePage').then((module) => ({ default: module.ProfilePage })))

function GuestFallback() {
  return (
    <div className="pt-6"><ListSkeleton rows={4} /></div>
  )
}

type GuestAppProps = { remoteFeed?: boolean }

/** 未登录入口：两栏对称布局，左侧固定栏仅保留公开导航、轻量登录入口和备案信息，所有页面均为只读浏览态。 */
export function GuestApp({ remoteFeed = false }: GuestAppProps) {
  const { hash, revision, route, backLabel, goBack } = useAppNavigation('', 'home')
  const query = useMemo(() => new URLSearchParams(hash.split('?')[1]), [hash])
  const graphUuid = query.get('graphUuid') ?? ''
  const problemUuid = route === 'problem' ? (query.get('problemUuid') ?? '') : ''
  const actionUuid = route === 'action' ? (query.get('actionUuid') ?? '') : ''
  const profileUserUuid = route === 'profile' ? (query.get('userUuid') ?? '') : ''
  const { graph: selectedGraph, actions: selectedActions, users } = useGraphContext('public', graphUuid, route === 'graph' || route === 'problem')
  const login = () => { window.location.hash = 'login' }
  const openGraph = (id: string) => { window.location.hash = 'graph?graphUuid=' + encodeURIComponent(id) }
  const openProblem = (id: string, targetProblemUuid: string) => {
    window.location.hash = 'graph?' + new URLSearchParams({ graphUuid: id, problemUuid: targetProblemUuid }).toString()
  }
  const openNode = (node: Pick<ActionNode, 'graphUuid' | 'uuid'>, mode: ActionDocumentMode) => {
    window.location.hash = 'graph?' + new URLSearchParams({ graphUuid: node.graphUuid, nodeUuid: node.uuid, document: mode }).toString()
  }

  const nodeUuid = query.get('nodeUuid')
  const guestProblemUuid = route === 'graph' ? query.get('problemUuid') : null
  const document = query.get('document')
  const externalFocus = nodeUuid
    ? { requestId: `guest:${revision}:${nodeUuid}:${document ?? 'objective'}`, nodeUuid, mode: (document === 'expression' ? document : 'objective') as ActionDocumentMode }
    : guestProblemUuid
      ? { requestId: `guest:${revision}:problem:${guestProblemUuid}`, problemUuid: guestProblemUuid }
      : undefined

  const isGraphRoute = route === 'graph' && Boolean(selectedGraph)
  const isProfileRoute = route === 'profile' && Boolean(profileUserUuid)
  const isActionRoute = route === 'action' && Boolean(actionUuid)
  const isProblemRoute = route === 'problem' && Boolean(problemUuid)
  const isDiscoveryRoute = !isGraphRoute && !isProfileRoute && !isActionRoute && !isProblemRoute

  const isListFullHeightRoute = isDiscoveryRoute || isProfileRoute

  return (
    <div className={'relative isolate mx-auto grid w-[min(1360px,calc(100%-72px))] grid-cols-[224px_minmax(0,1040px)] gap-[52px] max-[1000px]:w-[min(960px,calc(100%-48px))] max-[1000px]:grid-cols-[190px_minmax(0,1fr)] max-[1000px]:gap-[36px] max-[768px]:block max-[768px]:w-full max-[768px]:px-4 ' + (isGraphRoute
      ? 'h-dvh min-h-[600px] overflow-y-clip max-[1000px]:h-auto max-[1000px]:min-h-screen max-[1000px]:overflow-visible'
      : isListFullHeightRoute
        ? 'h-dvh min-h-[600px] overflow-y-clip max-[800px]:h-auto max-[800px]:min-h-screen max-[800px]:overflow-visible'
        : 'min-h-screen')}>
      <AppBackdrop />
      <GuestMobileTopBar isDiscoveryRoute={isDiscoveryRoute} onLogin={login} />
      {/* ── 左侧固定栏（桌面与平板）：品牌、公开导航、轻量登录入口与站点备案 ── */}
      <aside className="sticky top-0 flex h-screen flex-col py-[30px] pb-6 max-[768px]:hidden">
        <a className="inline-flex w-max rounded-sm" href="#home" title="引序 公开内容"><Brand /></a>
        <nav className="mt-7 shrink-0 grid gap-1.5">
          <a
            className={'flex items-center gap-3 rounded-lg px-3 py-3 text-[15px] font-medium transition hover:bg-soft hover:text-ink ' + (isDiscoveryRoute ? 'bg-soft font-semibold text-signal' : 'text-muted')}
            href="#home"
          >
            <Compass size={19} strokeWidth={1.8} />
            发现
          </a>
        </nav>
        <div className="mt-4 flex min-h-0 flex-1 flex-col justify-end gap-3">
          {isGraphRoute && selectedGraph && (
            <div className="min-h-0 overflow-y-auto overscroll-contain">
              <GraphDetailsAside graph={selectedGraph} users={users} />
            </div>
          )}
          <button className="primary-button w-full shrink-0" type="button" onClick={login} title="登录引序">
            <LogIn size={15} />
            登录
          </button>
          <div className="shrink-0">
            <SiteFooter />
          </div>
        </div>
      </aside>
      {/* ── 主内容区 ── */}
      <main className={'relative min-w-0 max-[768px]:pt-3 ' + (isGraphRoute
        ? 'flex h-full min-h-0 flex-col overflow-y-clip pt-[30px] pb-4 max-[1000px]:h-auto max-[1000px]:overflow-visible max-[768px]:pb-10'
        : isDiscoveryRoute
          ? 'flex h-full min-h-0 flex-col overflow-y-clip pt-[18px] pb-0 max-[800px]:h-auto max-[800px]:overflow-visible max-[800px]:pb-12'
          : isProfileRoute
            ? 'flex h-full min-h-0 flex-col overflow-y-clip pt-[30px] pb-0 max-[800px]:h-auto max-[800px]:overflow-visible max-[800px]:pb-12'
            : 'pt-[30px] pb-20 max-[768px]:pb-12')} id="top">
        {isProfileRoute ? (
          <>
            <div className="absolute -left-[42px] top-[30px] z-10 max-[768px]:static max-[768px]:mb-2">
              <BackButton label={backLabel} onBack={goBack} />
            </div>
            <Suspense fallback={<GuestFallback />}>
              <ProfilePage
                currentUserUuid=""
                followingIds={[]}
                active={isProfileRoute}
                onSetUserFollow={() => false}
                onOpenGraph={openGraph}
                onOpenNode={openNode}
                onOpenProblem={openProblem}
              />
            </Suspense>
          </>
        ) : isActionRoute ? (
          <>
            <div className="absolute -left-[42px] top-[30px] z-10 max-[768px]:static max-[768px]:mb-2">
              <BackButton label={backLabel} onBack={goBack} />
            </div>
            <Suspense fallback={<GuestFallback />}>
              <PersonalActionPage
                actionUuid={actionUuid}
                currentUserUuid=""
                onBack={goBack}
                onOpenGraph={openGraph}
                onOpenExpression={(targetGraphUuid, expressionUuid) => openNode({ graphUuid: targetGraphUuid, uuid: expressionUuid }, 'expression')}
              />
            </Suspense>
          </>
        ) : isProblemRoute ? (
          <>
            {selectedGraph && (
              <div className="absolute -left-[42px] top-[30px] z-10 max-[768px]:static max-[768px]:mb-2">
                <BackButton label={backLabel} onBack={goBack} />
              </div>
            )}
            <Suspense fallback={<GuestFallback />}>
              <ProblemPage
                graph={selectedGraph}
                problemUuid={problemUuid}
                actions={selectedActions}
                users={users}
                currentUserUuid=""
                onOpenNode={(uuid, mode = 'expression') => {
                  if (graphUuid) openNode({ graphUuid, uuid }, mode)
                }}
                onEditExpressionForProblem={() => login()}
                onRequireLogin={login}
              />
            </Suspense>
          </>
        ) : isGraphRoute && selectedGraph ? (
          <>
            <div className="absolute -left-[42px] top-[30px] z-10 max-[768px]:static max-[768px]:mb-2">
              <BackButton label={backLabel} onBack={goBack} />
            </div>
            <Suspense fallback={<GuestFallback />}>
              <GraphPage
                graph={selectedGraph}
                active
                externalFocus={externalFocus}
                currentUserUuid=""
                users={users}
                actions={selectedActions}
                onUpdateGraph={() => undefined}
                onDeleteGraph={() => { login(); return false }}
                following={false}
                onSetGraphFollow={() => { login(); return false }}
                onOpenProblem={(targetProblemUuid) => openProblem(selectedGraph.uuid, targetProblemUuid)}
                onRequireLogin={login}
              />
            </Suspense>
          </>
        ) : (
          <Discovery
            actions={[]}
            graphs={[]}
            users={users}
            active={isDiscoveryRoute}
            compactTop
            remoteFeed={remoteFeed}
            onOpenNode={openNode}
            onOpenExpression={(id, nodeUuid) => openNode({ graphUuid: id, uuid: nodeUuid }, 'expression')}
            onOpenGraph={openGraph}
            onOpenProblem={openProblem}
            onSearchGraphs={() => undefined}
          />
        )}
      </main>
      <div className="hidden border-t border-line/70 py-5 max-[768px]:block">
        <SiteFooter />
      </div>
    </div>
  )
}
