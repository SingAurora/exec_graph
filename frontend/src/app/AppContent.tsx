import { useQuery } from '@tanstack/react-query'
import { Suspense, lazy, useEffect, useMemo, useState } from 'react'
import type { PublishMcpDraftResult } from '../entities/mcp/api/mcp'
import { readNotifications } from '../entities/notification/api/notifications'
import { firstLevelPageCache } from '../shared/lib/query-cache'
import { useGraphContext } from './model/useGraphContext'
import { useAppCommands } from './model/useAppCommands'
import { ListSkeleton } from '../shared/ui/ListSkeleton'
import { useImageAssets } from '../features/media-upload/model/useImageAssets'
import { useAppNavigation } from './model/useAppNavigation'
import type { FollowedSources } from '../entities/following/model/types'
import type { AccountProfile, ProfileStats } from '../entities/profile/api/profiles'
import type { UserProfile } from '../entities/profile/model/types'
import type { ActionDocumentMode, ActionNode } from '../entities/expression/model/node-types'
import type { CreateGraphInput } from '../features/graph/model/types'
import type { Graph } from '../entities/graph/model/types'
import { GraphDetailsAside } from '../widgets/graph-detail/ui/GraphDetailsAside'
import { AppShell } from '../widgets/layout/AppShell'

const FollowingPage = lazy(() => import('../pages/FollowingPage').then((module) => ({ default: module.FollowingPage })))
const FeedPage = lazy(() => import('../pages/FeedPage').then((module) => ({ default: module.FeedPage })))
const GraphSearchResultsPage = lazy(() => import('../pages/GraphSearchResultsPage').then((module) => ({ default: module.GraphSearchResultsPage })))
const ProfilePage = lazy(() => import('../pages/ProfilePage').then((module) => ({ default: module.ProfilePage })))
const GraphPage = lazy(() => import('../pages/GraphPage').then((module) => ({ default: module.GraphPage })))
const ProblemPage = lazy(() => import('../pages/ProblemPage').then((module) => ({ default: module.ProblemPage })))
const PersonalActionPage = lazy(() => import('../pages/PersonalActionPage').then((module) => ({ default: module.PersonalActionPage })))
const PersonalActionCreatePage = lazy(() => import('../pages/PersonalActionCreatePage').then((module) => ({ default: module.PersonalActionCreatePage })))
const ExpressionComposePage = lazy(() => import('../pages/ExpressionComposePage').then((module) => ({ default: module.ExpressionComposePage })))
const DraftsPage = lazy(() => import('../pages/DraftsPage').then((module) => ({ default: module.DraftsPage })))
const McpPage = lazy(() => import('../pages/McpPage').then((module) => ({ default: module.McpPage })))
const SettingsPanel = lazy(() => import('../widgets/settings/SettingsPanel').then((module) => ({ default: module.SettingsPanel })))

function PageFallback() {
  return (
    <div className="pt-6"><ListSkeleton rows={4} /></div>
  )
}

type AppContentProps = {
  profile: AccountProfile
  sources: FollowedSources
  profileStats: ProfileStats
  onLogout: () => Promise<void>
}

/** 已登录应用装配层：把 Query 业务数据、路由和写入回调连接到页面及工作区。 */
export function AppContent({ profile, sources, profileStats, onLogout }: AppContentProps) {
  const commands = useAppCommands(profile.uuid)
  const imageAsset = useImageAssets()
  const { hash, revision, route, hasBackHistory, backLabel, navigate, goBack } = useAppNavigation(profile.uuid, 'my')
  const query = useMemo(() => new URLSearchParams(hash.split('?')[1]), [hash])
  const unreadNotificationQuery = useQuery({
    queryKey: ['notifications', 'unread'] as const,
    queryFn: ({ signal }) => readNotifications('unread', 1, signal),
    ...firstLevelPageCache,
  })
  const followingUnreadCount = (unreadNotificationQuery.data?.unreadExpressionCount ?? 0)
    + (unreadNotificationQuery.data?.unreadCitationCount ?? 0)
  const selectedMcpDraftUuid = (route === 'drafts' || route === 'mcp') ? (query.get('draftUuid') || undefined) : undefined
  const followingIds = sources.userUuids
  const followingGraphUuids = sources.graphUuids

  const [lastGraphUuid, setLastGraphUuid] = useState(query.get('graphUuid') ?? '')
  const problemUuid = route === 'problem' ? (query.get('problemUuid') ?? '') : ''
  const submitNodeUuid = route === 'problem' ? (query.get('submitNodeUuid') || undefined) : undefined
  const composeExpressionUuid = route === 'expression-compose' ? (query.get('expressionUuid') || undefined) : undefined
  const selectedGraphUuid = (route === 'graph' || route === 'problem' || route === 'expression-compose') ? query.get('graphUuid') ?? lastGraphUuid : lastGraphUuid
  const graphEnabled = route === 'graph' || route === 'problem' || route === 'expression-compose'
  const { graph: selectedGraph, graphs, actions, users, loading: graphLoading } = useGraphContext(profile.uuid, selectedGraphUuid, graphEnabled, route === 'graph')
  const selectedGraphActions = useMemo(() => actions.filter((action) => action.graphUuid === selectedGraphUuid), [actions, selectedGraphUuid])

  const externalFocus = useMemo(() => {
    if (route !== 'graph') return undefined
    const requestId = hash + ':' + revision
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

  const createGraph = async (input: CreateGraphInput) => {
    const graph = await commands.graphCreate.mutateAsync(input)
    openGraph(graph.uuid)
  }
  const updateGraph = async (graphUuid: string, patch: Pick<Graph, 'title' | 'description' | 'descriptionMarkdown' | 'avatar' | 'backgroundImage' | 'expressionPrompt'>) => {
    const graph = graphs.find((item) => item.uuid === graphUuid)
    if (!graph) throw new Error('引文图不存在')
    const avatarAssetUuid = await imageAsset(patch.avatar, graph.avatar, graph.avatarAssetUuid, 'graph:' + graphUuid)
    const backgroundAssetUuid = await imageAsset(patch.backgroundImage, graph.backgroundImage, graph.backgroundAssetUuid, 'graph:' + graphUuid)
    await commands.graphUpdate.mutateAsync({ graphUuid, expectedVersion: graph.version, title: patch.title, description: patch.description, avatarAssetUuid, backgroundAssetUuid, expressionPrompt: patch.expressionPrompt, descriptionMarkdown: patch.descriptionMarkdown })
  }
  const deleteGraph = async (graphUuid: string, expectedNodeCount: number) => {
    const graph = graphs.find((item) => item.uuid === graphUuid)
    if (!graph) return false
    await commands.graphDelete.mutateAsync({ graphUuid, expectedVersion: graph.version, expectedNodeCount })
    setLastGraphUuid('')
    navigate('my?tab=graphs')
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

  const viewingOwnProfile = route === 'profile' && query.get('userUuid') === profile.uuid
  const personalAreaActive = route === 'my' || route === 'profile'
  const [visitedTabs, setVisitedTabs] = useState(() => ({
    personal: personalAreaActive,
    home: route === 'home',
    following: route === 'following',
    drafts: route === 'drafts',
    mcp: route === 'mcp',
    settings: route === 'settings',
  }))
  useEffect(() => {
    setVisitedTabs((prev) => {
      const nextPersonal = prev.personal || personalAreaActive
      const nextHome = prev.home || route === 'home'
      const nextFollowing = prev.following || route === 'following'
      const nextDrafts = prev.drafts || route === 'drafts'
      const nextMcp = prev.mcp || route === 'mcp'
      const nextSettings = prev.settings || route === 'settings'
      if (
        nextPersonal === prev.personal
        && nextHome === prev.home
        && nextFollowing === prev.following
        && nextDrafts === prev.drafts
        && nextMcp === prev.mcp
        && nextSettings === prev.settings
      ) {
        return prev
      }
      return { personal: nextPersonal, home: nextHome, following: nextFollowing, drafts: nextDrafts, mcp: nextMcp, settings: nextSettings }
    })
  }, [personalAreaActive, route])
  const personalActionUuid = (route === 'action' || route === 'action-edit') ? (query.get('actionUuid') ?? '') : ''
  const personalActionFromMy = (route === 'action' || route === 'action-edit') && query.get('from') === 'my'
  const personalActionFromUser = (route === 'action' || route === 'action-edit') ? (query.get('fromUser') ?? '') : ''
  const personalActionDetailHash = (uuid: string) => {
    const params = new URLSearchParams({ actionUuid: uuid })
    if (personalActionFromMy) params.set('from', 'my')
    else if (personalActionFromUser) params.set('fromUser', personalActionFromUser)
    return 'action?' + params.toString()
  }

  return (
    <AppShell
      profile={profile}
      profileStats={profileStats}
      activeView={viewingOwnProfile ? 'my' : route}
      graphTitle={selectedGraph?.title}
      sidebarExtra={route === 'graph' && selectedGraph ? <GraphDetailsAside graph={selectedGraph} users={users} /> : undefined}
      followingUnreadCount={followingUnreadCount}
      backAction={
        route === 'graph-search' || route === 'graph' || route === 'action' || route === 'problem'
          ? { label: backLabel, onBack: goBack }
          : (route === 'drafts' || route === 'mcp') && selectedMcpDraftUuid
            ? { label: '返回草稿列表', onBack: () => navigate('drafts') }
            : route === 'profile' && (!viewingOwnProfile || hasBackHistory)
              ? { label: backLabel, onBack: goBack }
              : undefined
      }
      onLogout={onLogout}
    >
      {visitedTabs.personal && (
        <div hidden={!personalAreaActive} className={personalAreaActive ? 'flex min-h-0 flex-1 flex-col overflow-y-clip max-[800px]:overflow-visible' : undefined}>
          <Suspense fallback={<PageFallback />}>
            <ProfilePage
              currentUserUuid={profile.uuid} followingIds={followingIds} active={personalAreaActive}
              onCreateGraph={createGraph} onSetUserFollow={setUserFollow}
              onOpenGraph={openGraph} onOpenNode={openNode} onOpenProblem={openProblem}
            />
          </Suspense>
        </div>
      )}
      {visitedTabs.home && (
        <div hidden={route !== 'home'} className={route === 'home' ? 'flex min-h-0 flex-1 flex-col overflow-y-clip max-[800px]:overflow-visible' : undefined}>
          <Suspense fallback={<PageFallback />}>
            <FeedPage
              actions={actions} graphs={graphs} users={users} active={route === 'home'} remoteFeed
              onOpenGraph={openGraph} onOpenNode={openNode} onOpenProblem={openProblem}
              onOpenExpression={(graphUuid, nodeUuid) => openNode({ graphUuid, uuid: nodeUuid }, 'expression')}
              onSearchGraphs={openGraphSearch}
            />
          </Suspense>
        </div>
      )}
      {route === 'graph-search' && (
        <Suspense fallback={<PageFallback />}>
          <GraphSearchResultsPage
            params={query}
            onOpenGraph={openGraph} onSearch={openGraphSearch}
            onPageChange={(page) => openGraphSearch(query.get('query') ?? '', page)}
          />
        </Suspense>
      )}
      {visitedTabs.following && (
        <div hidden={route !== 'following'} className={route === 'following' ? 'flex min-h-0 flex-1 flex-col overflow-y-clip max-[800px]:overflow-visible' : undefined}>
          <Suspense fallback={<PageFallback />}>
            <FollowingPage
              scope={profile.uuid} sources={sources} active={route === 'following'}
              onOpenGraph={openGraph} onOpenNode={openNode}
              onOpenProblem={(graphUuid, targetProblemUuid, throughUpdateUuid) => openProblem(graphUuid, targetProblemUuid, undefined, throughUpdateUuid)}
              onSetGraphFollow={setGraphFollow} onSetUserFollow={setUserFollow}
              onSetProblemFollow={async (targetProblemUuid, following) => {
                await commands.followUpdate.mutateAsync({ kind: 'problem', targetUuid: targetProblemUuid, following })
                return true
              }}
            />
          </Suspense>
        </div>
      )}
      {selectedGraph && (
        <div hidden={route !== 'graph'} className={route === 'graph' ? 'flex min-h-0 flex-1 flex-col overflow-y-clip max-[1000px]:overflow-visible' : undefined}>
          <Suspense fallback={<PageFallback />}>
            <GraphPage
              key={selectedGraph.uuid} active={route === 'graph'} graph={selectedGraph}
              externalFocus={externalFocus} currentUserUuid={profile.uuid} users={users}
              actions={selectedGraphActions}
              onUpdateGraph={updateGraph}
              onDeleteGraph={deleteGraph}
              following={followingGraphUuids.includes(selectedGraph.uuid)} onSetGraphFollow={setGraphFollow}
              followingProblemUuids={sources.problemUuids}
              onSetProblemFollow={async (targetProblemUuid, following) => {
                await commands.followUpdate.mutateAsync({ kind: 'problem', targetUuid: targetProblemUuid, following })
                return true
              }}
              onEditExpressionForProblem={(_targetProblemUuid, node) => openExpressionCompose(selectedGraph.uuid, node.uuid)}
              onConsumeProblemSubmitNode={(targetProblemUuid) => {
                if (query.get('submitNodeUuid')) openProblem(selectedGraph.uuid, targetProblemUuid)
              }}
              onOpenProblem={(targetProblemUuid) => openProblem(selectedGraph.uuid, targetProblemUuid)}
              onComposeExpression={(revisingUuid) => openExpressionCompose(selectedGraph.uuid, revisingUuid)}
            />
          </Suspense>
        </div>
      )}
      {route === 'expression-compose' && (
        graphLoading ? <PageFallback /> : selectedGraph ? (
          <Suspense fallback={<PageFallback />}>
            <ExpressionComposePage
              key={`${selectedGraph.uuid}:${composeExpressionUuid ?? 'new'}`}
              graph={selectedGraph}
              currentUserUuid={profile.uuid}
              expressionUuid={composeExpressionUuid}
              onBack={() => composeExpressionUuid ? openNode({ graphUuid: selectedGraph.uuid, uuid: composeExpressionUuid }, 'expression') : openGraph(selectedGraph.uuid)}
              onPublished={(saved) => openNode({ graphUuid: saved.graphUuid, uuid: saved.uuid }, 'expression')}
            />
          </Suspense>
        ) : (
          <div className="empty-state"><p>引文图不存在或已删除</p><a className="quiet-button" href="#home">浏览发现</a></div>
        )
      )}
      {route === 'problem' && (
        graphLoading ? <PageFallback /> : problemUuid ? (
          <Suspense fallback={<PageFallback />}>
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
              onEditExpressionForProblem={(_targetProblemUuid, node) => openExpressionCompose(node.graphUuid || selectedGraphUuid, node.uuid)}
              onConsumeSubmitNode={() => {
                if (selectedGraphUuid && problemUuid && submitNodeUuid) openProblem(selectedGraphUuid, problemUuid)
              }}
            />
          </Suspense>
        ) : (
          <div className="empty-state"><p>请选择具体问题查看详情</p><a className="quiet-button" href="#home">浏览发现</a></div>
        )
      )}
      {route === 'action-create' && (
        <Suspense fallback={<PageFallback />}>
          <PersonalActionCreatePage
            onBack={() => navigate('my')}
            onCreated={(saved) => navigate('action?' + new URLSearchParams({ actionUuid: saved.uuid, from: 'my' }).toString())}
          />
        </Suspense>
      )}
      {route === 'action-edit' && (
        personalActionUuid ? (
          <Suspense fallback={<PageFallback />}>
            <PersonalActionCreatePage
              actionUuid={personalActionUuid}
              onBack={() => navigate(personalActionDetailHash(personalActionUuid))}
              onCreated={(saved) => navigate(personalActionDetailHash(saved.uuid))}
            />
          </Suspense>
        ) : (
          <div className="empty-state"><p>请选择具体的行动记录进行编辑</p><a className="quiet-button" href="#my">返回我的</a></div>
        )
      )}
      {route === 'action' && (
        personalActionUuid ? (
          <Suspense fallback={<PageFallback />}>
            <PersonalActionPage
              actionUuid={personalActionUuid}
              currentUserUuid={profile.uuid}
              onBack={goBack}
              onOpenGraph={openGraph}
              onOpenExpression={(targetGraphUuid, expressionUuid) => openNode({ graphUuid: targetGraphUuid, uuid: expressionUuid }, 'expression')}
            />
          </Suspense>
        ) : (
          <div className="empty-state"><p>请选择具体的行动记录查看详情</p><a className="quiet-button" href="#my">返回我的</a></div>
        )
      )}
      {route === 'graph' && !selectedGraph && (
        graphLoading
          ? <PageFallback />
          : <div className="empty-state"><p>引文图不存在或已删除</p><a className="quiet-button" href="#home">浏览发现</a></div>
      )}
      {visitedTabs.drafts && (
        <div hidden={route !== 'drafts'} className={route === 'drafts' ? 'flex min-h-0 flex-1 flex-col overflow-y-clip max-[800px]:overflow-visible' : undefined}>
          <Suspense fallback={<PageFallback />}>
            <DraftsPage
              userUuid={profile.uuid}
              active={route === 'drafts'}
              selectedDraftUuid={selectedMcpDraftUuid}
              onSelectDraft={(draftUuid) => navigate(draftUuid ? 'drafts?draftUuid=' + encodeURIComponent(draftUuid) : 'drafts')}
              onPublished={(res: PublishMcpDraftResult) => {
                if (res.kind === 'action') {
                  navigate('action?' + new URLSearchParams({ actionUuid: res.uuid, from: 'my' }).toString())
                } else if (res.graphUuid) {
                  openNode({ graphUuid: res.graphUuid, uuid: res.uuid }, 'expression')
                } else {
                  navigate('drafts')
                }
              }}
            />
          </Suspense>
        </div>
      )}
      {visitedTabs.mcp && (
        <div hidden={route !== 'mcp'} className={route === 'mcp' ? 'flex min-h-0 flex-1 flex-col overflow-y-clip max-[800px]:overflow-visible' : undefined}>
          <Suspense fallback={<PageFallback />}>
            <McpPage userUuid={profile.uuid} active={route === 'mcp'} />
          </Suspense>
        </div>
      )}
      {visitedTabs.settings && (
        <div hidden={route !== 'settings'} className={route === 'settings' ? 'flex min-h-0 flex-1 flex-col overflow-y-clip max-[800px]:overflow-visible' : undefined}>
          <Suspense fallback={<PageFallback />}>
            <SettingsPanel profile={profile} onSave={saveProfile} />
          </Suspense>
        </div>
      )}
    </AppShell>
  )
}
