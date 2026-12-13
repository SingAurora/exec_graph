import { useEffect, useMemo, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useQuery } from '@tanstack/react-query'
import { followingKeys, readFollowing } from '../entities/following/api/following'
import { profileStatsKey, readProfileStats, type ProfileStats } from '../entities/profile/api/profiles'
import { useGraphContext } from './model/useGraphContext'
import { useAppCommands } from './model/useAppCommands'
import { isAppView, isAuthView } from '../shared/lib/navigation'
import { ListSkeleton } from '../shared/ui/ListSkeleton'
import { useImageAssets } from '../features/media-upload/model/useImageAssets'
import { useAppNavigation } from './model/useAppNavigation'
import { actionWorkspaceHash, readActionWorkspaceRoute } from './model/action-workspace-route'
import type { FollowedSources } from '../entities/following/model/types'
import type { AccountProfile } from '../entities/profile/api/profiles'
import type { UserProfile } from '../entities/profile/model/types'
import type { CreateActionInput, UpdateActionInput } from '../features/action/api/commands'
import type { GenerationView } from '../features/action-generation/api/generation'
import { FollowingPage } from '../pages/FollowingPage'
import type { ActionDocumentMode, ActionNode } from '../entities/action/model/types'
import type { ActionReference } from '../entities/action/lib/references'
import type { CreateGraphInput } from '../features/graph/model/types'
import type { Graph } from '../entities/graph/model/types'
import { FeedPage } from '../pages/FeedPage'
import { GraphSearchResultsPage } from '../pages/GraphSearchResultsPage'
import { ProfilePage } from '../pages/ProfilePage'
import { GraphPage } from '../pages/GraphPage'
import { ProblemPage } from '../pages/ProblemPage'
import { PersonalActionPage } from '../pages/PersonalActionPage'
import { PersonalActionCreatePage } from '../pages/PersonalActionCreatePage'
import { ExpressionComposePage } from '../pages/ExpressionComposePage'
import { AuthScreen } from '../widgets/auth/AuthScreen'
import { GraphDetailsAside } from '../widgets/graph-details/ui/GraphDetailsAside'
import { GuestApp } from './GuestApp'
import { WorkspaceOutlet } from './ui/WorkspaceOutlet'
import { useAuthStore } from '../features/auth/model/auth-store'
import { NotFoundScreen } from './NotFoundScreen'
import { AppShell } from '../widgets/layout/AppShell'
import { SettingsPanel } from '../widgets/settings/SettingsPanel'
import { ActionArchivePage } from '../pages/ActionArchivePage'

const emptyProfileStats: ProfileStats = { actions: 0, expressions: 0, citations: 0 }
const emptySources: FollowedSources = { userUuids: [], graphUuids: [], problemUuids: [], users: [] }

function AuthLoading() {
  return (
    <main className="mx-auto w-[min(1360px,calc(100%-72px))] pt-[30px] max-[1000px]:w-[min(960px,calc(100%-48px))]">
      <div className="pt-6"><ListSkeleton rows={5} /></div>
    </main>
  )
}

/** 应用的数据入口：认证状态由 Zustand 提供，业务数据由 Query 提供。 */
export function App() {
  // ── 认证状态与业务数据 ──
  const status = useAuthStore((state) => state.status)
  const user = useAuthStore((state) => state.user)
  const authError = useAuthStore((state) => state.error)
  const bootstrap = useAuthStore((state) => state.bootstrap)
  const retryAuth = useAuthStore((state) => state.retry)
  const logout = useAuthStore((state) => state.logout)
  const client = useQueryClient()
  const [hash, setHash] = useState(() => window.location.hash)
  // ── 启动认证检查与 URL 同步 ──
  useEffect(() => {
    void bootstrap()
  }, [bootstrap])
  useEffect(() => {
    const sync = () => setHash(window.location.hash)
    window.addEventListener('hashchange', sync)
    return () => window.removeEventListener('hashchange', sync)
  }, [])
  // ── 账号切换时清理业务缓存 ──
  // 公开数据、游客数据和旧账号数据不能混用。
  const previousUserId = useRef(user?.uuid ?? null)
  useEffect(() => {
    const current = user?.uuid ?? null
    if (previousUserId.current === current) return
    previousUserId.current = current
    void client.cancelQueries()
    client.removeQueries()
  }, [client, user?.uuid])
  // ── 路由解析 ──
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
  // 登录成功后离开登录/注册地址，避免刷新后又回到认证页。
  useEffect(() => {
    if (status === 'signed-in' && isAuthView(rawView)) window.location.hash = 'my'
  }, [rawView, status])
  const exit = async () => {
    await logout()
    window.location.hash = 'login'
  }
  // ── 认证分支渲染 ──
  // 未知 hash 不静默回退首页。
  if (!knownRoute) return <NotFoundScreen />

  const renderSignedIn = (profile: AccountProfile) => (
    <>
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
    </>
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
      if (isAuthView(rawView)) return <AuthScreen key={authView} view={authView} />
      return <GuestApp remoteFeed />
    case 'signed-in':
      if (!user) return <AuthLoading />
      return renderSignedIn(user)
  }
}

/** 应用装配层：把 Query 中的业务数据、路由和写入回调连接到页面及工作区。 */
function AppContent({ profile, sources, profileStats, onLogout }: {
  profile: AccountProfile; sources: FollowedSources
  profileStats: ProfileStats
  onLogout: () => Promise<void>
}) {
  // ── 数据、路由和本地界面状态 ──
  const commands = useAppCommands(profile.uuid)
  const imageAsset = useImageAssets()
  const { hash, revision, route, graphBackHash, profileBackHash, navigate } = useAppNavigation(profile.uuid)
  // useMemo 缓存从现有数据计算出的结果；这里仅在 hash 改变时重新解析路由参数。
  const query = useMemo(() => new URLSearchParams(hash.split('?')[1]), [hash])
  // useState 保存客户端交互状态；业务资料由传入的 Query 数据提供。
  const followingIds = sources.userUuids, followingGraphUuids = sources.graphUuids
  // ── 当前图、节点和工作区 ──
  // 离开图进入编辑器或形成过程时，仍保留最近一张图，供返回后恢复阅读。
  const [lastGraphUuid, setLastGraphUuid] = useState(query.get('graphUuid') ?? '')
  const workspaceRoute = route === 'publish' ? readActionWorkspaceRoute(query) : undefined
  const workspaceMode = workspaceRoute?.mode ?? 'action'
  const workspaceGraphUuid = workspaceRoute?.graphUuid
  const workspaceProblemUuid = workspaceRoute?.problemUuid
  const workspaceParentUuid = workspaceRoute?.mode === 'action' ? workspaceRoute.parentUuid : undefined
  const workspaceActionUuid = workspaceRoute?.mode === 'expression' || workspaceRoute?.mode === 'action-edit'
    ? workspaceRoute.nodeUuid
    : undefined
  const [archiveActionId, setArchiveActionId] = useState<string>()
  const problemUuid = route === 'problem' ? (query.get('problemUuid') ?? '') : ''
  const submitNodeUuid = route === 'problem' ? (query.get('submitNodeUuid') || undefined) : undefined
  const composeExpressionUuid = route === 'expression-compose' ? (query.get('expressionUuid') || undefined) : undefined
  const selectedGraphUuid = (route === 'graph' || route === 'problem' || route === 'expression-compose') ? query.get('graphUuid') ?? lastGraphUuid : lastGraphUuid
  const graphContextUuid = route === 'publish' ? workspaceGraphUuid ?? '' : selectedGraphUuid
  const graphEnabled = route === 'graph' || route === 'publish' || route === 'problem' || route === 'expression-compose' || route === 'action-archive'
  const { graph: selectedGraph, graphs, actions, users, loading: graphLoading } = useGraphContext(profile.uuid, graphContextUuid, graphEnabled, route === 'graph')
  const selectedGraphActions = useMemo(() => actions.filter((action) => action.graphUuid === selectedGraphUuid), [actions, selectedGraphUuid])
  const workspaceParent = actions.find((node) => node.uuid === workspaceParentUuid && node.graphUuid === workspaceGraphUuid)
  const expressionAction = actions.find((node) => node.uuid === workspaceActionUuid && node.graphUuid === workspaceGraphUuid)
  const workspaceGraph = graphs.find((graph) => graph.uuid === workspaceGraphUuid)
  const archiveAction = actions.find((action) => action.uuid === archiveActionId)
  // ── 深链接定位 ──
  // 列表的深链接转成图内定位请求；每次 hashchange 的 revision 让定位请求保持唯一。
  const externalFocus = useMemo(() => {
    if (route !== 'graph') {
      return undefined
    }
    const requestId = hash + ':' + revision
    const referenceUuid = query.get('referenceUuid')
    if (referenceUuid) {
      return { requestId, referenceUuid }
    }
    const targetProblemUuid = query.get('problemUuid')
    if (targetProblemUuid) {
      return {
        requestId,
        problemUuid: targetProblemUuid,
        submitNodeUuid: query.get('submitNodeUuid') || undefined,
        throughUpdateUuid: query.get('throughUpdateUuid') || undefined,
      }
    }
    const nodeUuid = query.get('nodeUuid')
    return nodeUuid ? { requestId, nodeUuid, mode: query.get('document') === 'expression' ? 'expression' as const : 'objective' as const } : undefined
  }, [hash, query, route, revision])

  useEffect(() => {
    if ((route === 'graph' || route === 'problem' || route === 'expression-compose') && query.get('graphUuid')) {
      setLastGraphUuid(query.get('graphUuid')!)
    }
  }, [route, query])

  // ── 导航函数 ──
  // 这些函数只改目标 hash；节点、文档、问题和引用的实际选中状态由图详情组件接手。
  const openGraph = (graphUuid: string) => {
    setLastGraphUuid(graphUuid)
    navigate('graph?graphUuid=' + encodeURIComponent(graphUuid))
  }
  const openExpressionCompose = (graphUuid: string, expressionUuid?: string) => {
    setLastGraphUuid(graphUuid)
    const params = new URLSearchParams({ graphUuid })
    if (expressionUuid) params.set('expressionUuid', expressionUuid)
    navigate('expression-compose?' + params.toString())
  }
  const openProblem = (graphUuid: string, targetProblemUuid: string, targetSubmitNodeUuid?: string, throughUpdateUuid?: string) => {
    setLastGraphUuid(graphUuid)
    const params = new URLSearchParams({ graphUuid, problemUuid: targetProblemUuid })
    if (targetSubmitNodeUuid) params.set('submitNodeUuid', targetSubmitNodeUuid)
    if (throughUpdateUuid) params.set('throughUpdateUuid', throughUpdateUuid)
    navigate('graph?' + params.toString())
  }
  const openGraphSearch = (keyword: string, page = 1) => navigate('graph-search?' + new URLSearchParams({ query: keyword.trim(), page: String(page) }).toString())
  const openNode = (node: Pick<ActionNode, 'graphUuid' | 'uuid'>, mode: ActionDocumentMode) => {
    setLastGraphUuid(node.graphUuid)
    navigate('graph?graphUuid=' + encodeURIComponent(node.graphUuid) + '&nodeUuid=' + encodeURIComponent(node.uuid) + '&document=' + mode)
  }
  const openReference = (reference: ActionReference) => {
    setLastGraphUuid(reference.target.graphUuid)
    navigate('graph?graphUuid=' + encodeURIComponent(reference.target.graphUuid) + '&referenceUuid=' + encodeURIComponent(reference.uuid))
  }

  const startAction = (graphUuid: string, parent?: ActionNode, targetProblemUuid?: string) => {
    const nodes = actions.filter((node) => node.graphUuid === graphUuid)
    if (!graphs.some((graph) => graph.uuid === graphUuid) || (parent && !nodes.some((node) => node.uuid === parent.uuid))) {
      return
    }
    setLastGraphUuid(graphUuid)
    navigate(actionWorkspaceHash({ mode: 'action', graphUuid, parentUuid: parent?.uuid, problemUuid: targetProblemUuid }))
  }
  const createGraph = async (input: CreateGraphInput) => {
    const graph = await commands.graphCreate.mutateAsync(input)
    openGraph(graph.uuid)
  }
  const startActionEdit = (node: ActionNode) => {
    if (!actions.some((item) => item.uuid === node.uuid) || node.authorUuid !== profile.uuid) {
      return
    }
    setLastGraphUuid(node.graphUuid)
    navigate(actionWorkspaceHash({ mode: 'action-edit', graphUuid: node.graphUuid, nodeUuid: node.uuid }))
  }
  const startExpression = (node: ActionNode, targetProblemUuid?: string) => {
    if (!actions.some((item) => item.uuid === node.uuid) || node.authorUuid !== profile.uuid) {
      return
    }
    setLastGraphUuid(node.graphUuid)
    navigate(actionWorkspaceHash({ mode: 'expression', graphUuid: node.graphUuid, nodeUuid: node.uuid, problemUuid: targetProblemUuid }))
  }
  // ── 写操作 ──
  // mutateAsync 等待服务确认后才返回成功；expectedVersion 防止覆盖已被别人修改的版本。
  const confirmExpression = async (input: NonNullable<GenerationView['updateExpression']>) => {
    if (!workspaceActionUuid || !workspaceGraphUuid) {
      return false
    }
    const node = actions.find((item) => item.uuid === workspaceActionUuid)
    if (!node) {
      return false
    }
    if (input.nodeUuid !== node.uuid) return false
    await commands.expressionUpdate.mutateAsync(input)
    if (workspaceProblemUuid) {
      openProblem(workspaceGraphUuid, workspaceProblemUuid, node.uuid)
    } else {
      openGraph(workspaceGraphUuid)
    }
    return true
  }
  const updateGraph = async (graphUuid: string, patch: Pick<Graph, 'title' | 'description' | 'descriptionMarkdown' | 'avatar' | 'backgroundImage' | 'expressionPrompt'>) => {
    const graph = graphs.find((item) => item.uuid === graphUuid)
    if (!graph) {
      throw new Error('引文图不存在')
    }
    const avatarAssetUuid = await imageAsset(patch.avatar, graph.avatar, graph.avatarAssetUuid, 'graph:' + graphUuid)
    const backgroundAssetUuid = await imageAsset(patch.backgroundImage, graph.backgroundImage, graph.backgroundAssetUuid, 'graph:' + graphUuid)
    await commands.graphUpdate.mutateAsync({ graphUuid: graphUuid, expectedVersion: graph.version, title: patch.title, description: patch.description, avatarAssetUuid, backgroundAssetUuid, expressionPrompt: patch.expressionPrompt, descriptionMarkdown: patch.descriptionMarkdown })
  }
  const deleteGraph = async (graphUuid: string, expectedNodeCount: number) => {
    const graph = graphs.find((item) => item.uuid === graphUuid)
    if (!graph) {
      return false
    }
    await commands.graphDelete.mutateAsync({ graphUuid: graphUuid, expectedVersion: graph.version, expectedNodeCount })
    setLastGraphUuid('')
    setArchiveActionId(undefined)
    navigate('my?tab=graphs')
    return true
  }
  const confirmAction = async (input: CreateActionInput) => {
    if (!workspaceGraph || (workspaceParentUuid && !workspaceParent)) {
      return false
    }
    if (input.graphUuid !== workspaceGraph.uuid || input.parentUuid !== workspaceParent?.uuid) return false
    const action = await commands.actionCreate.mutateAsync(input)
    if (workspaceProblemUuid) {
      setLastGraphUuid(action.graphUuid)
      navigate(actionWorkspaceHash({
        mode: 'expression',
        graphUuid: action.graphUuid,
        nodeUuid: action.uuid,
        problemUuid: workspaceProblemUuid,
      }))
    } else {
      openNode({ ...action, graphUuid: action.graphUuid }, 'objective')
    }
    return true
  }
  const confirmActionEdit = async (input: UpdateActionInput) => {
    if (!workspaceActionUuid || !workspaceGraphUuid) {
      return false
    }
    const node = actions.find((item) => item.uuid === workspaceActionUuid)
    if (!node || input.nodeUuid !== node.uuid) return false
    const updated = await commands.actionUpdate.mutateAsync(input)
    openNode({ ...updated, graphUuid: updated.graphUuid }, 'objective')
    return true
  }
  const setUserFollow = async (id: string, following: boolean) => {
    await commands.followUpdate.mutateAsync({ kind: 'user', targetUuid: id, following })
    return true
  }
  const setGraphFollow = async (id: string, following: boolean) => {
    await commands.followUpdate.mutateAsync({ kind: 'graph', targetUuid: id, following })
    return true
  }
  const saveProfile = async (value: UserProfile) => {
    const avatarAssetUuid = await imageAsset(value.avatar, profile.avatar, profile.avatarAssetUuid, 'profile:' + profile.uuid)
    const backgroundAssetUuid = await imageAsset(value.backgroundImage, profile.backgroundImage, profile.backgroundAssetUuid, 'profile:' + profile.uuid)
    await commands.profileUpdate.mutateAsync({ name: value.name, bio: value.bio, bioMarkdown: value.bioMarkdown ?? false, gender: value.gender, locationCode: value.location?.code ?? null, avatarAssetUuid, backgroundAssetUuid, expectedVersion: profile.version })
  }
  const profileReturnGraph = route === 'profile' ? query.get('fromGraph') : null
  const profileReturn = profileReturnGraph ? () => openGraph(profileReturnGraph) : () => navigate(profileBackHash)
  const viewingOwnProfile = route === 'profile' && query.get('userUuid') === profile.uuid
  const personalAreaActive = route === 'my' || route === 'profile'
  const personalActionUuid = (route === 'action' || route === 'action-edit') ? (query.get('actionUuid') ?? '') : ''
  const personalActionFromMy = (route === 'action' || route === 'action-edit') && query.get('from') === 'my'
  const personalActionFromUser = (route === 'action' || route === 'action-edit') ? (query.get('fromUser') ?? '') : ''
  const personalActionDetailHash = (uuid: string) => {
    const params = new URLSearchParams({ actionUuid: uuid })
    if (personalActionFromMy) params.set('from', 'my')
    else if (personalActionFromUser) params.set('fromUser', personalActionFromUser)
    return 'action?' + params.toString()
  }
  const openPersonalActionEdit = (uuid: string) => {
    const params = new URLSearchParams({ actionUuid: uuid })
    if (personalActionFromMy) params.set('from', 'my')
    else if (personalActionFromUser) params.set('fromUser', personalActionFromUser)
    navigate('action-edit?' + params.toString())
  }
  const personalActionReturn = () => {
    if (personalActionFromMy) {
      navigate('my')
      return
    }
    if (personalActionFromUser) {
      navigate('profile?userUuid=' + encodeURIComponent(personalActionFromUser))
      return
    }
    navigate('home')
  }

  // ── 页面渲染 ──
  // hidden 而非卸载，保留各 Tab 的列表、筛选和阅读位置。
  return (
    <AppShell
      profile={profile}
      profileStats={profileStats}
      activeView={viewingOwnProfile ? 'my' : route}
      graphTitle={selectedGraph?.title}
      sidebarExtra={route === 'graph' && selectedGraph ? (
        <GraphDetailsAside graph={selectedGraph} users={users} />
      ) : undefined}
      backAction={
        route === 'graph-search' ? { label: '返回发现', onBack: () => navigate('home') }
            : route === 'graph' ? { label: '返回列表', onBack: () => navigate(graphBackHash) }
              : route === 'action'
                ? { label: personalActionFromMy ? '返回我的' : personalActionFromUser ? '返回主页' : '返回发现', onBack: personalActionReturn }
              : route === 'problem' && query.get('from') === 'following' ? { label: '返回关注', onBack: () => navigate('following') }
                : route === 'problem' && selectedGraphUuid ? { label: '返回引文图', onBack: () => openGraph(selectedGraphUuid) }
                : route === 'profile' && (!viewingOwnProfile || profileBackHash !== 'my')
                  ? { label: profileReturnGraph ? '返回引文图' : '返回', onBack: profileReturn }
                  : undefined
      }
      onLogout={onLogout}
    >
      <div
        hidden={!personalAreaActive}
        className={personalAreaActive ? 'flex min-h-0 flex-1 flex-col overflow-y-clip max-[800px]:overflow-visible' : undefined}
      >
        <ProfilePage
          currentUserUuid={profile.uuid} followingIds={followingIds} active={personalAreaActive}
          onCreateGraph={createGraph} onSetUserFollow={setUserFollow}
          onOpenGraph={openGraph} onOpenNode={openNode} onOpenProblem={openProblem}
        />
      </div>
      <div
        hidden={route !== 'home'}
        className={route === 'home' ? 'flex min-h-0 flex-1 flex-col overflow-y-clip max-[800px]:overflow-visible' : undefined}
      >
        <FeedPage
          actions={actions} graphs={graphs} users={users} active={route === 'home'} remoteFeed
          onOpenGraph={openGraph} onOpenNode={openNode} onOpenProblem={openProblem}
          onOpenExpression={(graphUuid, nodeUuid) => openNode({ graphUuid, uuid: nodeUuid }, 'expression')}
          onSearchGraphs={openGraphSearch}
        />
      </div>
      {route === 'graph-search' && (
        <GraphSearchResultsPage
          params={query}
          onOpenGraph={openGraph} onSearch={openGraphSearch}
          onPageChange={(page) => openGraphSearch(query.get('query') ?? '', page)}
        />
      )}
      <div
        hidden={route !== 'following'}
        className={route === 'following' ? 'flex min-h-0 flex-1 flex-col overflow-y-clip max-[800px]:overflow-visible' : undefined}
      >
        <FollowingPage
          scope={profile.uuid} sources={sources} active={route === 'following'}
          onOpenGraph={openGraph} onOpenNode={openNode} onOpenReference={openReference}
          onOpenProblem={(graphUuid, targetProblemUuid, throughUpdateUuid) => {
            openProblem(graphUuid, targetProblemUuid, undefined, throughUpdateUuid)
          }}
          onSetGraphFollow={setGraphFollow} onSetUserFollow={setUserFollow}
          onSetProblemFollow={async (targetProblemUuid, following) => {
            await commands.followUpdate.mutateAsync({ kind: 'problem', targetUuid: targetProblemUuid, following })
            return true
          }}
        />
      </div>
      {selectedGraph && (
        <div
          hidden={route !== 'graph'}
          className={route === 'graph' ? 'flex min-h-0 flex-1 flex-col overflow-y-clip max-[1000px]:overflow-visible' : undefined}
        >
          <GraphPage
            key={selectedGraph.uuid} active={route === 'graph'} graph={selectedGraph}
            externalFocus={externalFocus} currentUserUuid={profile.uuid} users={users}
            actions={selectedGraphActions}
            onCreateAction={startAction}
            onDeleteNode={async (node) => { await commands.actionDelete.mutateAsync({ nodeUuid: node.uuid, expectedVersion: node.version ?? 0 }) }}
            onContinueAction={(node) => startAction(selectedGraph.uuid, node)}
            onOpenActionArchive={(node) => {
              setLastGraphUuid(node.graphUuid)
              setArchiveActionId(node.uuid)
              navigate('action-archive')
            }}
            onUpdateGraph={updateGraph} onEditAction={startActionEdit} onEditExpression={startExpression}
            onClearExpression={async (node) => { await commands.expressionClear.mutateAsync({ nodeUuid: node.uuid, expectedVersion: node.version ?? 0 }) }}
            onDeleteGraph={deleteGraph}
            following={followingGraphUuids.includes(selectedGraph.uuid)} onSetGraphFollow={setGraphFollow}
            followingProblemUuids={sources.problemUuids}
            onSetProblemFollow={async (targetProblemUuid, following) => {
              await commands.followUpdate.mutateAsync({ kind: 'problem', targetUuid: targetProblemUuid, following })
              return true
            }}
            onStartNewActionForProblem={(targetProblemUuid, parentUuid) => {
              const parent = parentUuid ? selectedGraphActions.find((item) => item.uuid === parentUuid) : undefined
              startAction(selectedGraph.uuid, parent, targetProblemUuid)
            }}
            onEditExpressionForProblem={(targetProblemUuid, node) => {
              startExpression(node, targetProblemUuid)
            }}
            onConsumeProblemSubmitNode={(targetProblemUuid) => {
              if (query.get('submitNodeUuid')) {
                openProblem(selectedGraph.uuid, targetProblemUuid)
              }
            }}
            onOpenProblem={(targetProblemUuid) => openProblem(selectedGraph.uuid, targetProblemUuid)}
            onComposeExpression={(revisingUuid) => openExpressionCompose(selectedGraph.uuid, revisingUuid)}
          />
        </div>
      )}
      {route === 'expression-compose' && (
        graphLoading ? (
          <div className="pt-6"><ListSkeleton rows={4} /></div>
        ) : selectedGraph ? (
          <ExpressionComposePage
            key={`${selectedGraph.uuid}:${composeExpressionUuid ?? 'new'}`}
            graph={selectedGraph}
            currentUserUuid={profile.uuid}
            expressionUuid={composeExpressionUuid}
            onBack={() => {
              if (composeExpressionUuid) {
                openNode({ graphUuid: selectedGraph.uuid, uuid: composeExpressionUuid }, 'expression')
              } else {
                openGraph(selectedGraph.uuid)
              }
            }}
            onPublished={(saved) => {
              openNode({ graphUuid: saved.graphUuid, uuid: saved.uuid }, 'expression')
            }}
          />
        ) : (
          <div className="empty-state">
            <p>引文图不存在或已删除</p>
            <a className="quiet-button" href="#home">浏览发现</a>
          </div>
        )
      )}
      {route === 'problem' && (
        graphLoading ? <div className="pt-6"><ListSkeleton rows={4} /></div> : problemUuid ? (
          <ProblemPage
            graph={selectedGraph}
            problemUuid={problemUuid}
            submitNodeUuid={submitNodeUuid}
            actions={selectedGraphActions}
            users={users}
            currentUserUuid={profile.uuid}
            following={sources.problemUuids.includes(problemUuid)}
            throughUpdateUuid={query.get('throughUpdateUuid') ?? undefined}
            onSetProblemFollow={async (following) => {
              await commands.followUpdate.mutateAsync({ kind: 'problem', targetUuid: problemUuid, following })
              return true
            }}
            onOpenNode={(nodeUuid, mode = 'expression') => {
              if (selectedGraphUuid) openNode({ graphUuid: selectedGraphUuid, uuid: nodeUuid }, mode)
            }}
            onStartNewActionForProblem={(targetProblemUuid, parentUuid) => {
              if (!selectedGraphUuid) return
              const parentNode = parentUuid ? selectedGraphActions.find((item) => item.uuid === parentUuid) : undefined
              startAction(selectedGraphUuid, parentNode, targetProblemUuid)
            }}
            onEditExpressionForProblem={(targetProblemUuid, node) => {
              startExpression(node, targetProblemUuid)
            }}
            onConsumeSubmitNode={() => {
              if (selectedGraphUuid && problemUuid && submitNodeUuid) {
                openProblem(selectedGraphUuid, problemUuid)
              }
            }}
          />
        ) : (
          <div className="empty-state">
            <p>请选择具体问题查看详情</p>
            <a className="quiet-button" href="#home">浏览发现</a>
          </div>
        )
      )}
      {route === 'action-create' && (
        <PersonalActionCreatePage
          onBack={() => navigate('my')}
          onCreated={(saved) => {
            navigate('action?' + new URLSearchParams({ actionUuid: saved.uuid, from: 'my' }).toString())
          }}
        />
      )}
      {route === 'action-edit' && (
        personalActionUuid ? (
          <PersonalActionCreatePage
            actionUuid={personalActionUuid}
            onBack={() => navigate(personalActionDetailHash(personalActionUuid))}
            onCreated={(saved) => {
              navigate(personalActionDetailHash(saved.uuid))
            }}
          />
        ) : (
          <div className="empty-state">
            <p>请选择具体的行动记录进行编辑</p>
            <a className="quiet-button" href="#my">返回我的</a>
          </div>
        )
      )}
      {route === 'action' && (
        personalActionUuid ? (
          <PersonalActionPage
            actionUuid={personalActionUuid}
            currentUserUuid={profile.uuid}
            onBack={personalActionReturn}
            onEdit={openPersonalActionEdit}
            onOpenGraph={openGraph}
            onOpenExpression={(targetGraphUuid, expressionUuid) => openNode({ graphUuid: targetGraphUuid, uuid: expressionUuid }, 'expression')}
          />
        ) : (
          <div className="empty-state">
            <p>请选择具体的行动记录查看详情</p>
            <a className="quiet-button" href="#my">返回我的</a>
          </div>
        )
      )}
      {route === 'publish' && (
        graphLoading ? <div className="pt-6"><ListSkeleton rows={4} /></div> : <WorkspaceOutlet
          mode={workspaceMode}
          graph={workspaceGraph}
          parent={workspaceParent}
          parentUuid={workspaceParentUuid}
          problemUuid={workspaceProblemUuid}
          node={expressionAction}
          actions={actions}
          profile={profile}
          users={users}
          onBack={(targetGraphUuid, targetProblemUuid) => (
            targetProblemUuid ? openProblem(targetGraphUuid, targetProblemUuid) : openGraph(targetGraphUuid)
          )}
          onConfirmAction={confirmAction}
          onConfirmActionEdit={confirmActionEdit}
          onConfirmExpression={confirmExpression}
        />
      )}
      {route === 'action-archive' && (
        graphLoading ? <div className="pt-6"><ListSkeleton rows={4} /></div> : archiveAction && selectedGraph ? (
          <ActionArchivePage
            graph={selectedGraph} node={archiveAction} actions={selectedGraphActions} users={users}
            onBack={() => openGraph(selectedGraph.uuid)}
            onSelectSource={(id) => {
              setArchiveActionId(id)
              window.scrollTo(0, 0)
            }}
          />
        ) : (
          <div className="empty-state">
            <p>请从行动节点查看形成过程</p>
            <a className="quiet-button" href="#home">浏览发现</a>
          </div>
        )
      )}
      {route === 'graph' && !selectedGraph && (
        graphLoading
          ? <div className="pt-6"><ListSkeleton rows={4} /></div>
          : <div className="empty-state">
            <p>引文图不存在或已删除</p>
            <a className="quiet-button" href="#home">浏览发现</a>
          </div>
      )}
      <div
        hidden={route !== 'settings'}
        className={route === 'settings' ? 'flex min-h-0 flex-1 flex-col overflow-y-clip max-[800px]:overflow-visible' : undefined}
      >
        <SettingsPanel profile={profile} onSave={saveProfile}/>
      </div>
    </AppShell>
  )
}
