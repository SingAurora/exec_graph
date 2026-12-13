import { ArrowLeft, Lightbulb, LocateFixed, Maximize2, Minimize2, PenLine, Plus, Settings2, Target } from 'lucide-react'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { getActionContextIds } from '../../../entities/action/lib/graph'
import type { ActionDocumentMode, ActionNode, BranchMode } from '../../../entities/action/model/types'
import { ExpressionSortFilter, type ExpressionSort } from '../../../entities/action/ui/ExpressionSortFilter'
import {
  expressionKeys,
  readGraphCitationNetwork,
  readGraphExpressions,
} from '../../../entities/expression/api/expressions'
import { ExpressionListRow } from '../../../entities/expression/ui/ExpressionListRow'
import type { Graph } from '../../../entities/graph/model/types'
import { GraphHeader } from '../../../entities/graph/ui/GraphHeader'
import type { ProblemFeedSort } from '../../../entities/problem/model/types'
import { ProblemSortFilter } from '../../../entities/problem/ui/ProblemSortFilter'
import type { UserProfile } from '../../../entities/profile/model/types'
import { useAppearanceStore } from '../../../features/appearance/model/appearance-store'
import { FollowButton } from '../../../features/follow/ui/FollowButton'
import { DeleteGraph } from '../../../features/graph/ui/DeleteGraph'
import { GraphSettingsPanel } from '../../../features/graph/ui/GraphSettingsPanel'
import { firstLevelPageCache } from '../../../shared/lib/query-cache'
import { observeListEnd } from '../../../shared/lib/useInfiniteList'
import { EmptyState } from '../../../shared/ui/empty-state/EmptyState'
import { ListEnd } from '../../../shared/ui/ListEnd'
import { ListSkeleton } from '../../../shared/ui/ListSkeleton'
import { SearchInput } from '../../../shared/ui/SearchInput'
import { TabsContent, TabsList, TabsRoot, TabsTrigger } from '../../../shared/ui/tabs/Tabs'
import { ActionGraph } from '../../action-graph/ui/ActionGraph'
import { ExpressionDetailBody } from '../../expression-detail/ui/ExpressionDetailBody'
import { ProblemDetail } from '../../problem-detail/ui/ProblemDetail'
import { ProblemListTab } from '../../problem-list/ui/ProblemListTab'
import { adaptCitationNetworkForGraph } from '../lib/citation-network-adapter'
import {
  clearGraphTabSearch,
  createGraphTabSearchState,
  submitGraphTabSearch,
  updateGraphTabDraft,
} from '../lib/tab-search'
import { GraphCitationEdgePane } from './GraphCitationEdgePane'

/** 图详情接收业务数据及应用层回调；界面不直接组装底层基础设施。 */
export type GraphDetailProps = {
  graph: Graph
  active?: boolean
  externalFocus?: { requestId: string } & (
    | { nodeUuid: string; mode: ActionDocumentMode }
    | { referenceUuid: string }
    | { problemUuid: string; submitNodeUuid?: string; throughUpdateUuid?: string }
  )
  currentUserUuid: string
  users: UserProfile[]
  actions: ActionNode[]
  onCreateAction: (graphUuid: string) => void
  onContinueAction: (node: ActionNode, mode: BranchMode) => void
  onOpenActionArchive: (node: ActionNode) => void
  onUpdateGraph: (graphUuid: string, patch: Pick<Graph, 'title' | 'description' | 'descriptionMarkdown' | 'avatar' | 'backgroundImage' | 'expressionPrompt'>) => void | Promise<void>
  onEditAction?: (node: ActionNode) => void
  onEditExpression: (node: ActionNode) => void
  onClearExpression?: (node: ActionNode) => Promise<void>
  onDeleteNode: (node: ActionNode) => Promise<void>
  onDeleteGraph: (graphUuid: string, expectedNodeCount: number) => boolean | Promise<boolean>
  following: boolean
  onSetGraphFollow: (graphUuid: string, following: boolean) => boolean | Promise<boolean>
  followingProblemUuids?: string[]
  onSetProblemFollow?: (problemUuid: string, following: boolean) => boolean | Promise<boolean>
  onStartNewActionForProblem?: (problemUuid: string, parentUuid?: string) => void
  onEditExpressionForProblem?: (problemUuid: string, node: ActionNode) => void
  onConsumeProblemSubmitNode?: (problemUuid: string) => void
  onComposeExpression?: (revisingExpressionUuid?: string) => void
  onOpenProblem?: (problemUuid: string) => void
  onRequireLogin?: () => void
}

type GraphTab = 'expressions' | 'problems' | 'settings'

/** 图详情：顶部保留 GraphHeader，下方锁高为「左固定引文节点图 + 右独立滚动 3 Tab / 原地详情」。 */
export function GraphDetail({
  graph,
  active = true,
  externalFocus,
  currentUserUuid,
  users,
  actions,
  onUpdateGraph,
  onDeleteGraph,
  following,
  onSetGraphFollow,
  followingProblemUuids = [],
  onSetProblemFollow,
  onStartNewActionForProblem,
  onEditExpressionForProblem,
  onConsumeProblemSubmitNode,
  onComposeExpression,
  onRequireLogin,
}: GraphDetailProps) {
  const handledExternalFocus = useRef<string | undefined>(undefined)
  const createProblemButtonRef = useRef<HTMLButtonElement>(null)
  const exprEndRef = useRef<HTMLParagraphElement>(null)
  const rightScrollRef = useRef<HTMLDivElement>(null)
  const tabScroll = useRef<Partial<Record<GraphTab, number>>>({})

  const [activeTab, setActiveTab] = useState<GraphTab>(
    externalFocus && 'problemUuid' in externalFocus ? 'problems' : 'expressions',
  )
  const [createProblemOpen, setCreateProblemOpen] = useState(false)
  const [readingExprUuid, setReadingExprUuid] = useState<string | null>(
    externalFocus && 'nodeUuid' in externalFocus ? externalFocus.nodeUuid : null,
  )
  const [selectedReferenceUuid, setSelectedReferenceUuid] = useState<string | null>(
    externalFocus && 'referenceUuid' in externalFocus ? externalFocus.referenceUuid : null,
  )
  const [readingProblemUuid, setReadingProblemUuid] = useState<string | null>(
    externalFocus && 'problemUuid' in externalFocus ? externalFocus.problemUuid : null,
  )
  const [problemMeta, setProblemMeta] = useState<{ submitNodeUuid?: string; throughUpdateUuid?: string } | null>(
    externalFocus && 'problemUuid' in externalFocus
      ? { submitNodeUuid: externalFocus.submitNodeUuid, throughUpdateUuid: externalFocus.throughUpdateUuid }
      : null,
  )
  const [graphExpanded, setGraphExpanded] = useState(false)
  const [focusRequest, setFocusRequest] = useState(0)
  const [locateRequest, setLocateRequest] = useState(0)
  const [tabSearch, setTabSearch] = useState(createGraphTabSearchState)
  const [expressionSort, setExpressionSort] = useState<ExpressionSort>('citations')
  const [problemSort, setProblemSort] = useState<ProblemFeedSort>('answers')
  const [hoveredListExprUuid, setHoveredListExprUuid] = useState<string | null>(null)
  const background = useAppearanceStore((state) => state.graphBackground)

  const expressionsQuery = useInfiniteQuery({
    queryKey: expressionKeys.graphList(graph.uuid, tabSearch.submitted.expressions, expressionSort),
    queryFn: ({ pageParam, signal }) => readGraphExpressions(graph.uuid, {
      keyword: tabSearch.submitted.expressions,
      sort: expressionSort,
      page: pageParam,
      pageSize: 20,
      signal,
    }),
    initialPageParam: 1,
    getNextPageParam: (lastPage, allPages) => (lastPage.hasMore ? allPages.length + 1 : undefined),
    enabled: active && activeTab === 'expressions',
    ...firstLevelPageCache,
  })

  const networkQuery = useQuery({
    queryKey: expressionKeys.graphNetwork(graph.uuid),
    queryFn: ({ signal }) => readGraphCitationNetwork(graph.uuid, signal),
    enabled: active && Boolean(graph.uuid),
    ...firstLevelPageCache,
  })

  const {
    hasNextPage: hasMoreExpressions,
    isFetchingNextPage: fetchingMoreExpressions,
    fetchNextPage: fetchMoreExpressions,
  } = expressionsQuery

  useEffect(() => observeListEnd(
    exprEndRef.current,
    active && !readingExprUuid && !selectedReferenceUuid && activeTab === 'expressions' && Boolean(hasMoreExpressions) && !fetchingMoreExpressions,
    () => { void fetchMoreExpressions() },
  ), [active, readingExprUuid, selectedReferenceUuid, activeTab, hasMoreExpressions, fetchingMoreExpressions, fetchMoreExpressions])

  const expressionItems = useMemo(() => {
    const seen = new Set<string>()
    const out = []
    for (const page of expressionsQuery.data?.pages ?? []) {
      for (const item of page.items) {
        if (seen.has(item.uuid)) continue
        seen.add(item.uuid)
        out.push(item)
      }
    }
    return out
  }, [expressionsQuery.data?.pages])

  const networkGraph = useMemo(
    () => adaptCitationNetworkForGraph(networkQuery.data, users),
    [networkQuery.data, users],
  )

  const networkCitations = networkQuery.data?.citations
  const citationByReferenceKey = useMemo(() => {
    const map = new Map<string, NonNullable<typeof networkCitations>[number]>()
    for (const cite of networkCitations ?? []) {
      map.set(`${cite.sourceExpressionUuid}:${cite.targetExpressionUuid}`, cite)
    }
    return map
  }, [networkCitations])

  const selectedCitation = selectedReferenceUuid ? citationByReferenceKey.get(selectedReferenceUuid) : undefined

  // 只在选中表达详情时高亮对应链路；在列表浏览时保持空数组，左图安静稳定不变。
  const highlightedPath = useMemo(() => {
    if (!readingExprUuid || selectedReferenceUuid) return []
    const tip = networkGraph.actions.find((node) => node.uuid === readingExprUuid)
    if (!tip) return []
    const contextIds = getActionContextIds(networkGraph.actions, tip.uuid)
    const chain = networkGraph.actions.filter((node) => contextIds.has(node.uuid) && node.uuid !== tip.uuid)
    return [...chain, tip]
  }, [networkGraph.actions, readingExprUuid, selectedReferenceUuid])

  const expressionTotal = expressionsQuery.data?.pages[0]?.total ?? graph.expressionCount ?? expressionItems.length
  const participantUuids = useMemo(() => {
    const ids = new Set<string>(graph.participantUuids ?? [])
    for (const item of expressionItems) ids.add(item.authorUuid)
    for (const item of networkGraph.actions) ids.add(item.authorUuid)
    return [...ids]
  }, [graph.participantUuids, expressionItems, networkGraph.actions])

  const canEditGraph = graph.ownerUuid === currentUserUuid
  const isParticipant = canEditGraph || participantUuids.includes(currentUserUuid)
  const canAccessSettings = canEditGraph || isParticipant
  const deletionDisabledReason = canEditGraph && expressionTotal === 0 ? undefined : (canEditGraph ? '当前引文图下已有观点，暂不可删除' : '仅创建者可删除引文图')

  const switchTab = (nextTab: GraphTab) => {
    if (nextTab === activeTab) return
    if (rightScrollRef.current) tabScroll.current[activeTab] = rightScrollRef.current.scrollTop
    setActiveTab(nextTab)
  }

  useLayoutEffect(() => {
    if (!active || readingExprUuid || selectedReferenceUuid || readingProblemUuid) return
    const frame = requestAnimationFrame(() => {
      if (rightScrollRef.current) rightScrollRef.current.scrollTop = tabScroll.current[activeTab] ?? 0
    })
    return () => cancelAnimationFrame(frame)
  }, [active, activeTab, readingExprUuid, selectedReferenceUuid, readingProblemUuid])

  useLayoutEffect(() => {
    if (!active || !externalFocus || externalFocus.requestId === handledExternalFocus.current) return
    handledExternalFocus.current = externalFocus.requestId
    if ('nodeUuid' in externalFocus) {
      setSelectedReferenceUuid(null)
      setReadingProblemUuid(null)
      setProblemMeta(null)
      setReadingExprUuid(externalFocus.nodeUuid)
      setGraphExpanded(false)
      setFocusRequest((value) => value + 1)
    } else if ('referenceUuid' in externalFocus) {
      setReadingExprUuid(null)
      setReadingProblemUuid(null)
      setProblemMeta(null)
      setSelectedReferenceUuid(externalFocus.referenceUuid)
      setGraphExpanded(false)
    } else if ('problemUuid' in externalFocus) {
      setActiveTab('problems')
      setReadingExprUuid(null)
      setSelectedReferenceUuid(null)
      setReadingProblemUuid(externalFocus.problemUuid)
      setProblemMeta({
        submitNodeUuid: externalFocus.submitNodeUuid,
        throughUpdateUuid: externalFocus.throughUpdateUuid,
      })
      setGraphExpanded(false)
    }
  }, [active, externalFocus])

  const openExpressionDetail = (expressionUuid: string) => {
    if (rightScrollRef.current && !readingExprUuid && !selectedReferenceUuid && !readingProblemUuid) {
      tabScroll.current[activeTab] = rightScrollRef.current.scrollTop
    }
    setSelectedReferenceUuid(null)
    setReadingProblemUuid(null)
    setProblemMeta(null)
    setReadingExprUuid(expressionUuid)
    setGraphExpanded(false)
    setFocusRequest((value) => value + 1)
    requestAnimationFrame(() => {
      if (rightScrollRef.current) rightScrollRef.current.scrollTop = 0
    })
  }

  const openReferenceDetail = (referenceKey: string) => {
    if (rightScrollRef.current && !readingExprUuid && !selectedReferenceUuid && !readingProblemUuid) {
      tabScroll.current[activeTab] = rightScrollRef.current.scrollTop
    }
    setReadingExprUuid(null)
    setReadingProblemUuid(null)
    setProblemMeta(null)
    setSelectedReferenceUuid(referenceKey)
    setGraphExpanded(false)
    requestAnimationFrame(() => {
      if (rightScrollRef.current) rightScrollRef.current.scrollTop = 0
    })
  }

  const openProblemDetail = (problemUuid: string) => {
    if (rightScrollRef.current && !readingExprUuid && !selectedReferenceUuid && !readingProblemUuid) {
      tabScroll.current[activeTab] = rightScrollRef.current.scrollTop
    }
    setActiveTab('problems')
    setReadingExprUuid(null)
    setSelectedReferenceUuid(null)
    setReadingProblemUuid(problemUuid)
    setProblemMeta(null)
    setGraphExpanded(false)
    requestAnimationFrame(() => {
      if (rightScrollRef.current) rightScrollRef.current.scrollTop = 0
    })
  }

  const closeDetailToList = () => {
    setReadingExprUuid(null)
    setSelectedReferenceUuid(null)
    setReadingProblemUuid(null)
    setProblemMeta(null)
  }

  const openWriteExpression = () => {
    if (!currentUserUuid) {
      onRequireLogin?.()
      return
    }
    onComposeExpression?.()
  }

  const openCreateProblem = () => {
    if (!currentUserUuid) {
      onRequireLogin?.()
      return
    }
    setCreateProblemOpen(true)
  }

  const isAuthenticated = Boolean(currentUserUuid)
  const inDetailMode = Boolean(readingExprUuid || selectedCitation || readingProblemUuid)
  const backToListLabel = activeTab === 'problems' ? '返回问题列表' : activeTab === 'expressions' ? '返回观点列表' : '返回列表'

  return (
    <section className="flex h-full min-h-0 flex-col overflow-y-clip max-[1000px]:h-auto max-[1000px]:overflow-visible">
      <div className="shrink-0">
        <GraphHeader
          graph={graph}
          participantCount={participantUuids.length}
          expressionCount={expressionTotal}
          citationCount={networkQuery.data?.citations.length ?? expressionItems.reduce((sum, item) => sum + item.citationCount, 0)}
          problemCount={graph.problemCount ?? 0}
          lastActionAt={expressionItems[0]?.createdAt ?? graph.lastActionAt}
          actions={isAuthenticated ? (
            <div className="flex items-center gap-2">
              <FollowButton kind="graph" name={graph.title} following={following} onChange={(next) => onSetGraphFollow(graph.uuid, next)} />
            </div>
          ) : undefined}
        />
      </div>

      {/* 下方锁高双栏：左固定 Cytoscape 引文图，右独立滚动内容区 */}
      <div
        className={`mt-4 grid min-h-0 flex-1 gap-5 max-[960px]:grid-cols-1 max-[960px]:gap-4 ${graphExpanded ? 'grid-cols-1' : 'grid-cols-[minmax(320px,42%)_minmax(0,1fr)]'}`}
      >
        {/* 左侧固定引文节点图 */}
        <div className="flex min-h-[380px] flex-col overflow-hidden rounded-xl border border-line/80 bg-surface lg:min-h-0 [&>.action-graph-panel]:border-r-0">
          {networkQuery.isLoading ? (
            <div className="p-4"><ListSkeleton rows={4} compact /></div>
          ) : networkQuery.isError ? (
            <div className="grid flex-1 place-items-center p-6 text-center">
              <EmptyState
                compact
                title="引文网络加载失败"
                description={networkQuery.error instanceof Error ? networkQuery.error.message : '请检查网络后重试'}
                action={(
                  <button type="button" className="quiet-button mt-1 text-xs" onClick={() => { void networkQuery.refetch() }}>
                    重新加载
                  </button>
                )}
              />
            </div>
          ) : networkGraph.actions.length === 0 ? (
            <div className="grid flex-1 place-items-center p-6 text-center">
              <EmptyState
                compact
                title="引文网络尚未生长"
                description="在右侧发布观点并引用他人观点后，节点与引用关系会实时呈现在这里。"
              />
            </div>
          ) : (
            <ActionGraph
              actions={networkGraph.actions}
              highlightedPath={highlightedPath}
              users={networkGraph.users}
              selectedId={readingExprUuid ?? undefined}
              selectedReferenceUuid={selectedReferenceUuid ?? undefined}
              hoveredNodeUuid={!inDetailMode && activeTab === 'expressions' ? hoveredListExprUuid : null}
              background={background}
              active={active}
              focusRequest={focusRequest}
              locateRequest={locateRequest}
              detailsVisible={!graphExpanded}
              extraControls={(
                <button
                  className="action-graph-icon-button"
                  type="button"
                  title={graphExpanded ? '恢复左右分栏' : '全宽展开节点图'}
                  onClick={() => setGraphExpanded((prev) => !prev)}
                >
                  {graphExpanded ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
                </button>
              )}
              onSelect={openExpressionDetail}
              onSelectReference={openReferenceDetail}
              onClearHighlight={closeDetailToList}
            />
          )}
        </div>

        {/* 右侧独立滚动内容区（3 个 Tab 或点击后的详情） */}
        <div
          hidden={graphExpanded}
          className="flex min-h-0 min-w-0 flex-col overflow-y-clip max-[960px]:overflow-visible"
        >
          {inDetailMode ? (
            <div className="flex min-h-0 flex-1 flex-col overflow-y-clip">
              <div className="flex shrink-0 items-center justify-between gap-2 border-b border-line/70 pb-3" data-graph-detail-bar>
                <button type="button" className="text-button text-xs" onClick={closeDetailToList}>
                  <ArrowLeft size={14} />
                  {backToListLabel}
                </button>
                {readingExprUuid && (
                  <button
                    type="button"
                    className="text-button text-xs"
                    title="在左侧节点图中居中定位这条观点"
                    onClick={() => setLocateRequest((value) => value + 1)}
                  >
                    <LocateFixed size={14} />
                    定位节点
                  </button>
                )}
              </div>
              <div ref={rightScrollRef} className="min-h-0 flex-1 overflow-y-auto overscroll-contain list-scroll pt-4 pb-6 max-[960px]:mr-0 max-[960px]:pr-0">
                {readingExprUuid && (
                  <ExpressionDetailBody
                    key={readingExprUuid}
                    expressionUuid={readingExprUuid}
                    currentUserUuid={currentUserUuid}
                    showTitle
                    onAfterDelete={closeDetailToList}
                    onOpenExpression={openExpressionDetail}
                    onOpenProblem={openProblemDetail}
                    onRevise={(detail) => {
                      onComposeExpression?.(detail.uuid)
                    }}
                  />
                )}
                {selectedCitation && !readingExprUuid && (
                  <GraphCitationEdgePane
                    citation={selectedCitation}
                    onOpenExpression={openExpressionDetail}
                  />
                )}
                {readingProblemUuid && !readingExprUuid && !selectedCitation && (
                  <ProblemDetail
                    key={readingProblemUuid}
                    embedded
                    graph={graph}
                    problemUuid={readingProblemUuid}
                    submitNodeUuid={problemMeta?.submitNodeUuid}
                    throughUpdateUuid={problemMeta?.throughUpdateUuid}
                    actions={actions}
                    users={users}
                    currentUserUuid={currentUserUuid}
                    following={followingProblemUuids.includes(readingProblemUuid)}
                    onSetProblemFollow={onSetProblemFollow
                      ? (next) => onSetProblemFollow(readingProblemUuid, next)
                      : undefined}
                    onOpenNode={(nodeUuid) => openExpressionDetail(nodeUuid)}
                    onStartNewActionForProblem={(targetProblemUuid, parentUuid) => {
                      onStartNewActionForProblem?.(targetProblemUuid, parentUuid)
                    }}
                    onEditExpressionForProblem={(targetProblemUuid, node) => {
                      onEditExpressionForProblem?.(targetProblemUuid, node)
                    }}
                    onConsumeSubmitNode={() => {
                      setProblemMeta((curr) => (curr ? { ...curr, submitNodeUuid: undefined } : null))
                      onConsumeProblemSubmitNode?.(readingProblemUuid)
                    }}
                    onRequireLogin={onRequireLogin}
                  />
                )}
              </div>
            </div>
          ) : (
            <TabsRoot
              value={activeTab}
              onValueChange={(value) => switchTab(value as GraphTab)}
              className="flex min-h-0 flex-1 flex-col overflow-y-clip"
            >
              <div className="shrink-0 bg-paper pb-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <TabsList flush showDivider={false} compact>
                      <TabsTrigger value="expressions">
                        <span className="inline-flex items-center gap-1.5"><Lightbulb size={15} />观点</span>
                      </TabsTrigger>
                      <TabsTrigger value="problems">
                        <span className="inline-flex items-center gap-1.5"><Target size={15} />问题</span>
                      </TabsTrigger>
                      {canAccessSettings && (
                        <TabsTrigger value="settings">
                          <span className="inline-flex items-center gap-1.5"><Settings2 size={15} />设置</span>
                        </TabsTrigger>
                      )}
                    </TabsList>
                  </div>
                  {isAuthenticated && activeTab === 'expressions' && (
                    <button
                      type="button"
                      title="结合个人行动依据与本引文图他人引用，与固定 AI 对话生成新观点"
                      onClick={openWriteExpression}
                      className="pill-action-button"
                    >
                      <PenLine size={13} />
                      写观点
                    </button>
                  )}
                  {isAuthenticated && activeTab === 'problems' && (
                    <button
                      ref={createProblemButtonRef}
                      type="button"
                      title="在这张引文图下发起新问题"
                      onClick={openCreateProblem}
                      className="pill-action-button"
                    >
                      <Plus size={14} />
                      发起问题
                    </button>
                  )}
                </div>

                {(activeTab === 'expressions' || activeTab === 'problems') && (
                  <div className="mt-3 flex flex-wrap items-center gap-2.5">
                    {activeTab === 'expressions' && (
                      <>
                        <div className="min-w-0 flex-1">
                          <SearchInput
                            label="观点"
                            placeholder="搜索观点标题或正文"
                            value={tabSearch.drafts.expressions}
                            onChange={(value) => setTabSearch((current) => updateGraphTabDraft(current, 'expressions', value))}
                            onSubmit={() => setTabSearch((current) => submitGraphTabSearch(current, 'expressions'))}
                            onClear={() => setTabSearch((current) => clearGraphTabSearch(current, 'expressions'))}
                            size="wide"
                          />
                        </div>
                        <ExpressionSortFilter value={expressionSort} onChange={setExpressionSort} size="wide" />
                      </>
                    )}
                    {activeTab === 'problems' && (
                      <>
                        <div className="min-w-0 flex-1">
                          <SearchInput
                            label="问题"
                            placeholder="搜索问题标题或规则"
                            value={tabSearch.drafts.problems}
                            onChange={(value) => setTabSearch((current) => updateGraphTabDraft(current, 'problems', value))}
                            onSubmit={() => setTabSearch((current) => submitGraphTabSearch(current, 'problems'))}
                            onClear={() => setTabSearch((current) => clearGraphTabSearch(current, 'problems'))}
                            size="wide"
                          />
                        </div>
                        <ProblemSortFilter value={problemSort} onChange={setProblemSort} size="wide" />
                      </>
                    )}
                  </div>
                )}
              </div>

              <div ref={rightScrollRef} className="min-h-0 flex-1 overflow-y-auto overscroll-contain list-scroll pb-6 max-[960px]:mr-0 max-[960px]:pr-0">
                <TabsContent value="expressions" keepMounted>
                  {tabSearch.submitted.expressions && !expressionsQuery.isLoading && !expressionsQuery.isError && (
                    <p className="pb-2 text-xs leading-5 text-muted">找到 {expressionTotal} 条观点</p>
                  )}
                  {expressionsQuery.isLoading ? (
                    <div className="pt-4"><ListSkeleton rows={3} /></div>
                  ) : expressionsQuery.isError ? (
                    <EmptyState
                      compact
                      title="观点列表加载失败"
                      description={expressionsQuery.error instanceof Error ? expressionsQuery.error.message : '请检查网络后重试'}
                      action={(
                        <button type="button" className="quiet-button mt-1 text-xs" onClick={() => { void expressionsQuery.refetch() }}>
                          重新加载
                        </button>
                      )}
                    />
                  ) : expressionItems.length === 0 ? (
                    tabSearch.submitted.expressions ? (
                      <EmptyState compact title="没有找到匹配的观点" description="换个关键词试试" />
                    ) : (
                      <EmptyState
                        title="这张引文图还没有发布观点"
                        description={isAuthenticated ? '点击右上角「写观点」，选用你的个人行动依据与固定 AI 对话生成第一条观点。' : '当前引文图暂无公开观点。'}
                      />
                    )
                  ) : (
                    <div className="min-w-0">
                      <section className="divide-y divide-line/60">
                        {expressionItems.map((expr) => (
                          <div
                            key={expr.uuid}
                            onMouseEnter={() => setHoveredListExprUuid(expr.uuid)}
                            onMouseLeave={() => setHoveredListExprUuid((curr) => (curr === expr.uuid ? null : curr))}
                          >
                            <ExpressionListRow
                              expression={expr}
                              searchQuery={tabSearch.submitted.expressions}
                              showGraphLink={false}
                              onOpen={(item) => {
                                setHoveredListExprUuid(null)
                                openExpressionDetail(item.uuid)
                              }}
                            />
                          </div>
                        ))}
                      </section>
                      <ListEnd ref={exprEndRef} hasMore={Boolean(hasMoreExpressions)} className="py-7" />
                    </div>
                  )}
                </TabsContent>

                <TabsContent value="problems" keepMounted>
                  <ProblemListTab
                    graphUuid={graph.uuid}
                    active={active && !inDetailMode && activeTab === 'problems'}
                    searchQuery={tabSearch.submitted.problems}
                    sort={problemSort}
                    canCreate={isAuthenticated}
                    createOpen={isAuthenticated && createProblemOpen}
                    createButtonRef={createProblemButtonRef}
                    onOpenCreate={openCreateProblem}
                    onCloseCreate={() => setCreateProblemOpen(false)}
                    onOpenProblem={(problemUuid) => { openProblemDetail(problemUuid) }}
                  />
                </TabsContent>

                {canAccessSettings && (
                  <TabsContent value="settings" keepMounted>
                    <GraphSettingsPanel
                      id="graph-settings"
                      graph={graph}
                      canEdit={canEditGraph}
                      onSave={(patch) => onUpdateGraph(graph.uuid, patch)}
                      deletionAction={isParticipant && (
                        <DeleteGraph
                          title={graph.title}
                          nodeCount={expressionTotal}
                          disabledReason={deletionDisabledReason}
                          onDelete={(count) => onDeleteGraph(graph.uuid, count)}
                        />
                      )}
                    />
                  </TabsContent>
                )}
              </div>
            </TabsRoot>
          )}
        </div>
      </div>
    </section>
  )
}
