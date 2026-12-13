import { Compass, LogIn } from 'lucide-react'
import { isAppView, useHashRoute } from '../shared/lib/navigation'
import { AppBackdrop } from '../widgets/layout/AppBackdrop'
import { Brand } from '../shared/ui/Brand'
import { BackButton } from '../shared/ui/navigation/BackButton'
import { SiteFooter } from '../shared/ui/SiteFooter'
import { Discovery } from '../widgets/discovery/ui/Discovery'
import { GraphDetailsAside } from '../widgets/graph-details/ui/GraphDetailsAside'
import { GraphPage } from '../pages/GraphPage'
import { ProblemPage } from '../pages/ProblemPage'
import { PersonalActionPage } from '../pages/PersonalActionPage'
import { ProfilePage } from '../pages/ProfilePage'
import type { ActionDocumentMode, ActionNode } from '../entities/action/model/types'
import { useGraphContext } from './model/useGraphContext'

type GuestAppProps = { remoteFeed?: boolean }

/** 未登录入口：两栏对称布局，左侧固定栏仅保留公开导航、轻量登录入口和备案信息，所有页面均为只读浏览态。 */
export function GuestApp({ remoteFeed = false }: GuestAppProps) {
  const [route, navigate] = useHashRoute('home', isAppView)
  const query = new URLSearchParams(window.location.hash.split('?')[1])
  const graphUuid = query.get('graphUuid') ?? ''
  const problemUuid = route === 'problem' ? (query.get('problemUuid') ?? '') : ''
  const actionUuid = route === 'action' ? (query.get('actionUuid') ?? '') : ''
  const profileUserUuid = route === 'profile' ? (query.get('userUuid') ?? '') : ''
  const profileFromGraph = route === 'profile' ? (query.get('fromGraph') ?? '') : ''
  const actionFromUser = route === 'action' ? (query.get('fromUser') ?? '') : ''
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
  const referenceUuid = query.get('referenceUuid')
  const guestProblemUuid = route === 'graph' ? query.get('problemUuid') : null
  const document = query.get('document')
  const externalFocus = nodeUuid
    ? { requestId: `guest:${nodeUuid}:${document ?? 'objective'}`, nodeUuid, mode: (document === 'expression' ? document : 'objective') as ActionDocumentMode }
    : referenceUuid
      ? { requestId: `guest:${referenceUuid}`, referenceUuid }
      : guestProblemUuid
        ? { requestId: `guest:problem:${guestProblemUuid}`, problemUuid: guestProblemUuid }
        : undefined

  const isGraphRoute = route === 'graph' && Boolean(selectedGraph)
  const isProfileRoute = route === 'profile' && Boolean(profileUserUuid)
  const isActionRoute = route === 'action' && Boolean(actionUuid)
  const isProblemRoute = route === 'problem' && Boolean(problemUuid)
  const isDiscoveryRoute = !isGraphRoute && !isProfileRoute && !isActionRoute && !isProblemRoute

  const isListFullHeightRoute = isDiscoveryRoute || isProfileRoute

  return (
    <div className={'relative isolate mx-auto grid w-[min(1360px,calc(100%-72px))] grid-cols-[224px_minmax(0,1040px)] gap-[52px] max-[1000px]:w-[min(960px,calc(100%-48px))] max-[1000px]:grid-cols-[190px_minmax(0,1fr)] max-[1000px]:gap-[36px] ' + (isGraphRoute
      ? 'h-dvh min-h-[600px] overflow-y-clip max-[1000px]:h-auto max-[1000px]:min-h-screen max-[1000px]:overflow-visible'
      : isListFullHeightRoute
        ? 'h-dvh min-h-[600px] overflow-y-clip max-[800px]:h-auto max-[800px]:min-h-screen max-[800px]:overflow-visible'
        : 'min-h-screen')}>
      <AppBackdrop />
      {/* ── 左侧固定栏：品牌、公开导航、轻量登录入口与站点备案 ── */}
      <aside className="sticky top-0 flex h-screen flex-col py-[30px] pb-6">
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
      <main className={'relative min-w-0 ' + (isGraphRoute
        ? 'flex h-full min-h-0 flex-col overflow-y-clip pt-[30px] pb-4 max-[1000px]:h-auto max-[1000px]:overflow-visible'
        : isDiscoveryRoute
          ? 'flex h-full min-h-0 flex-col overflow-y-clip pt-[18px] pb-0 max-[800px]:h-auto max-[800px]:overflow-visible max-[800px]:pb-20'
          : isProfileRoute
            ? 'flex h-full min-h-0 flex-col overflow-y-clip pt-[30px] pb-0 max-[800px]:h-auto max-[800px]:overflow-visible max-[800px]:pb-20'
            : 'pt-[30px] pb-20')} id="top">
        {isProfileRoute ? (
          <>
            <div className="absolute -left-[38px] top-[30px] z-10">
              <BackButton
                label={profileFromGraph ? '返回引文图' : '返回发现'}
                onBack={() => {
                  if (profileFromGraph) openGraph(profileFromGraph)
                  else navigate('home')
                }}
              />
            </div>
            <ProfilePage
              currentUserUuid=""
              followingIds={[]}
              active={isProfileRoute}
              onSetUserFollow={() => false}
              onOpenGraph={openGraph}
              onOpenNode={openNode}
              onOpenProblem={openProblem}
            />
          </>
        ) : isActionRoute ? (
          <>
            <div className="absolute -left-[42px] top-[30px] z-10">
              <BackButton
                label={actionFromUser ? '返回主页' : '返回发现'}
                onBack={() => {
                  if (actionFromUser) window.location.hash = 'profile?userUuid=' + encodeURIComponent(actionFromUser)
                  else navigate('home')
                }}
              />
            </div>
            <PersonalActionPage
              actionUuid={actionUuid}
              currentUserUuid=""
              onBack={() => {
                if (actionFromUser) window.location.hash = 'profile?userUuid=' + encodeURIComponent(actionFromUser)
                else navigate('home')
              }}
              onOpenGraph={openGraph}
              onOpenExpression={(targetGraphUuid, expressionUuid) => openNode({ graphUuid: targetGraphUuid, uuid: expressionUuid }, 'expression')}
            />
          </>
        ) : isProblemRoute ? (
          <>
            {selectedGraph && (
              <div className="absolute -left-[38px] top-[30px] z-10">
                <BackButton label="返回引文图" onBack={() => openGraph(selectedGraph.uuid)} />
              </div>
            )}
            <ProblemPage
              graph={selectedGraph}
              problemUuid={problemUuid}
              actions={selectedActions}
              users={users}
              currentUserUuid=""
              onOpenNode={(uuid, mode = 'expression') => {
                if (graphUuid) openNode({ graphUuid, uuid }, mode)
              }}
              onStartNewActionForProblem={() => login()}
              onEditExpressionForProblem={() => login()}
              onRequireLogin={login}
            />
          </>
        ) : isGraphRoute && selectedGraph ? (
          <>
            <div className="absolute -left-[38px] top-[30px] z-10">
              <BackButton label="返回发现" onBack={() => navigate('home')} />
            </div>
            <GraphPage
              graph={selectedGraph}
              active
              externalFocus={externalFocus}
              currentUserUuid=""
              users={users}
              actions={selectedActions}
              onCreateAction={login}
              onContinueAction={login}
              onOpenActionArchive={login}
              onUpdateGraph={() => undefined}
              onEditAction={login}
              onEditExpression={login}
              onClearExpression={async () => { login() }}
              onDeleteNode={async () => { login() }}
              onDeleteGraph={() => { login(); return false }}
              following={false}
              onSetGraphFollow={() => { login(); return false }}
              onOpenProblem={(targetProblemUuid) => openProblem(selectedGraph.uuid, targetProblemUuid)}
              onRequireLogin={login}
            />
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
    </div>
  )
}
