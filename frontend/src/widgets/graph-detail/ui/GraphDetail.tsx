import { ArrowLeft, Lightbulb, Plus, Settings2, Target, X } from 'lucide-react'
import { useRef, useState } from 'react'
import type { ActionNode } from '../../../entities/expression/model/node-types'
import { ExpressionSortFilter } from '../../../entities/expression/ui/ExpressionSortFilter'
import { ExpressionTagSearchInput } from '../../../entities/expression/ui/ExpressionTagSearchInput'
import type { Graph } from '../../../entities/graph/model/types'
import { GraphHeader } from '../../../entities/graph/ui/GraphHeader'
import { ProblemSortFilter } from '../../../entities/problem/ui/ProblemSortFilter'
import type { UserProfile } from '../../../entities/profile/model/types'
import { useAppearanceStore } from '../../../features/appearance/model/appearance-store'
import { FollowButton } from '../../../features/follow/ui/FollowButton'
import { DeleteGraph } from '../../../features/graph/ui/DeleteGraph'
import { GraphSettingsPanel } from '../../../features/graph/ui/GraphSettingsPanel'
import { SearchInput } from '../../../shared/ui/SearchInput'
import { TabsContent, TabsList, TabsRoot, TabsTrigger } from '../../../shared/ui/tabs/Tabs'
import { Tooltip } from '../../../shared/ui/tooltip/Tooltip'
import { ExpressionDetailBody } from '../../expression-detail/ui/ExpressionDetailBody'
import { ProblemDetail } from '../../problem-detail/ui/ProblemDetail'
import { ProblemListTab } from '../../problem-list/ui/ProblemListTab'
import {
  clearGraphTabSearch,
  submitGraphTabSearch,
  updateGraphTabDraft,
} from '../lib/tab-search'
import { useGraphDetailState, type GraphExternalFocus, type GraphTab } from '../model/useGraphDetailState'
import { GraphExpressionsPane } from './GraphExpressionsPane'
import { GraphNetworkPane } from './GraphNetworkPane'

/** 图详情接收业务数据及应用层回调；界面不直接组装底层基础设施。 */
export type GraphDetailProps = {
  graph: Graph
  active?: boolean
  externalFocus?: GraphExternalFocus
  currentUserUuid: string
  users: UserProfile[]
  actions: ActionNode[]
  onUpdateGraph: (graphUuid: string, patch: Pick<Graph, 'title' | 'description' | 'descriptionMarkdown' | 'avatar' | 'backgroundImage' | 'expressionPrompt'>) => void | Promise<void>
  onDeleteGraph: (graphUuid: string, expectedNodeCount: number) => boolean | Promise<boolean>
  following: boolean
  onSetGraphFollow: (graphUuid: string, following: boolean) => boolean | Promise<boolean>
  followingProblemUuids?: string[]
  onSetProblemFollow?: (problemUuid: string, following: boolean) => boolean | Promise<boolean>
  onEditExpressionForProblem?: (problemUuid: string, node: ActionNode) => void
  onConsumeProblemSubmitNode?: (problemUuid: string) => void
  onComposeExpression?: (revisingExpressionUuid?: string) => void
  onOpenProblem?: (problemUuid: string) => void
  onRequireLogin?: () => void
}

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
  onEditExpressionForProblem,
  onConsumeProblemSubmitNode,
  onRequireLogin,
}: GraphDetailProps) {
  const createProblemButtonRef = useRef<HTMLButtonElement>(null)
  const [createProblemOpen, setCreateProblemOpen] = useState(false)
  const background = useAppearanceStore((state) => state.graphBackground)
  const isAuthenticated = Boolean(currentUserUuid)
  const state = useGraphDetailState({ graph, active, isAuthenticated, externalFocus, users })

  const canEditGraph = graph.ownerUuid === currentUserUuid
  const isParticipant = canEditGraph || state.participantUuids.includes(currentUserUuid)
  const canAccessSettings = canEditGraph || isParticipant
  const deletionDisabledReason = canEditGraph && state.expressionTotal === 0
    ? undefined
    : (canEditGraph ? '当前引文图下已有观点，暂不可删除' : '仅创建者可删除引文图')

  const openCreateProblem = () => {
    if (!currentUserUuid) {
      onRequireLogin?.()
      return
    }
    setCreateProblemOpen(true)
  }

  const inDetailMode = Boolean(state.readingExprUuid || state.readingProblemUuid)
  const previousDetail = state.detailHistory.at(-1)
  const backPrevLabel = previousDetail?.kind === 'problem' ? '返回问题详情' : '返回上一观点'
  const backToListLabel = state.activeTab === 'problems' ? '返回问题列表' : state.activeTab === 'expressions' ? '返回观点列表' : '返回列表'

  return (
    <section className="flex h-full min-h-0 flex-col overflow-y-clip max-[1000px]:h-auto max-[1000px]:overflow-visible">
      <div className="shrink-0">
        <GraphHeader
          graph={graph}
          participantCount={state.participantUuids.length}
          expressionCount={state.expressionTotal}
          citationCount={state.networkQuery.data?.citations.length ?? state.expressionItems.reduce((sum, item) => sum + item.citationCount, 0)}
          problemCount={graph.problemCount ?? 0}
          lastActionAt={state.expressionItems[0]?.createdAt ?? graph.lastActionAt}
          actions={isAuthenticated ? (
            <div className="flex items-center gap-2">
              <FollowButton kind="graph" name={graph.title} following={following} onChange={(next) => onSetGraphFollow(graph.uuid, next)} />
            </div>
          ) : undefined}
        />
      </div>

      <div
        className={`mt-4 grid min-h-0 flex-1 gap-5 max-[960px]:grid-cols-1 max-[960px]:gap-4 ${state.graphExpanded ? 'grid-cols-1' : 'grid-cols-[minmax(320px,42%)_minmax(0,1fr)]'}`}
      >
        <GraphNetworkPane
          loading={state.networkQuery.isLoading}
          error={state.networkQuery.isError ? state.networkQuery.error : null}
          actions={state.networkGraph.actions}
          users={state.networkGraph.users}
          highlightedPath={state.highlightedPath}
          problemHighlight={state.problemHighlight}
          selectedId={state.readingExprUuid ?? undefined}
          hoveredNodeUuid={state.readingProblemOnly ? state.hoveredProblemNodeUuid : (!inDetailMode && state.activeTab === 'expressions' ? state.hoveredListExprUuid : null)}
          background={background}
          active={active}
          focusRequest={state.focusRequest}
          expanded={state.graphExpanded}
          onToggleExpand={() => state.setGraphExpanded((prev) => !prev)}
          onRetry={() => { void state.networkQuery.refetch() }}
          onSelectNode={state.openExpressionDetail}
          onClearHighlight={state.closeDetailToList}
        />

        <div
          hidden={state.graphExpanded}
          className="flex min-h-0 min-w-0 flex-col overflow-y-clip max-[960px]:overflow-visible"
        >
          {inDetailMode ? (
            <div className="flex min-h-0 flex-1 flex-col overflow-y-clip">
              <div className="flex shrink-0 items-center justify-between gap-2 border-b border-line/70 pb-2.5" data-graph-detail-bar>
                <div className="flex min-w-0 items-center gap-1.5">
                  {previousDetail && (
                    <Tooltip content={backPrevLabel} side="bottom">
                      <button
                        type="button"
                        title={backPrevLabel}
                        onClick={state.goBackInDetail}
                        data-graph-detail-back
                        className="inline-flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-md border-0 bg-transparent p-0 text-muted transition-colors hover:bg-soft hover:text-signal focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal"
                      >
                        <ArrowLeft size={15} strokeWidth={1.9} />
                      </button>
                    </Tooltip>
                  )}
                  <h2 className="inline-flex items-center gap-1.5 text-sm font-semibold leading-5 text-ink">
                    {state.readingProblemUuid && !state.readingExprUuid ? (
                      <><Target size={15} className="shrink-0 text-signal" />问题详情</>
                    ) : (
                      <><Lightbulb size={15} className="shrink-0 text-signal" />观点详情</>
                    )}
                  </h2>
                </div>
                <Tooltip content={backToListLabel} side="bottom">
                  <button
                    type="button"
                    title={backToListLabel}
                    onClick={state.closeDetailToList}
                    className="inline-flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-md border-0 bg-transparent p-0 text-muted transition-colors hover:bg-soft hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal"
                  >
                    <X size={16} strokeWidth={1.8} />
                  </button>
                </Tooltip>
              </div>
              <div ref={state.rightScrollRef} className="min-h-0 flex-1 overflow-y-auto overscroll-contain list-scroll pt-4 pb-6 max-[960px]:mr-0 max-[960px]:pr-0">
                {state.readingExprUuid && (
                  <ExpressionDetailBody
                    key={state.readingExprUuid}
                    expressionUuid={state.readingExprUuid}
                    currentUserUuid={currentUserUuid}
                    showTitle
                    onAfterDelete={state.closeDetailToList}
                    onOpenExpression={state.openExpressionDetail}
                    onOpenProblem={state.openProblemDetail}
                  />
                )}
                {state.readingProblemUuid && !state.readingExprUuid && (
                  <ProblemDetail
                    key={state.readingProblemUuid}
                    embedded
                    graph={graph}
                    problemUuid={state.readingProblemUuid}
                    submitNodeUuid={state.problemMeta?.submitNodeUuid}
                    throughUpdateUuid={state.problemMeta?.throughUpdateUuid}
                    actions={state.networkGraph.actions.length > 0 ? state.networkGraph.actions : actions}
                    users={users}
                    currentUserUuid={currentUserUuid}
                    following={followingProblemUuids.includes(state.readingProblemUuid)}
                    onSetProblemFollow={onSetProblemFollow ? (next) => onSetProblemFollow(state.readingProblemUuid!, next) : undefined}
                    onOpenNode={(nodeUuid) => state.openExpressionDetail(nodeUuid)}
                    onHoverNode={state.setHoveredProblemNodeUuid}
                    onEditExpressionForProblem={(targetProblemUuid, node) => onEditExpressionForProblem?.(targetProblemUuid, node)}
                    onConsumeSubmitNode={() => {
                      state.setProblemMeta((curr) => (curr ? { ...curr, submitNodeUuid: undefined } : null))
                      onConsumeProblemSubmitNode?.(state.readingProblemUuid!)
                    }}
                    onRequireLogin={onRequireLogin}
                  />
                )}
              </div>
            </div>
          ) : (
            <TabsRoot
              value={state.activeTab}
              onValueChange={(value) => state.switchTab(value as GraphTab)}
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
                  {isAuthenticated && state.activeTab === 'problems' && (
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

                {(state.activeTab === 'expressions' || state.activeTab === 'problems') && (
                  <div className="mt-3 flex flex-wrap items-center gap-2.5">
                    {state.activeTab === 'expressions' && (
                      <>
                        <div className="min-w-0 flex-1">
                          <ExpressionTagSearchInput
                            rawInput={state.tabSearch.drafts.expressions}
                            activeTag={state.activeExprTag}
                            parsed={state.parsedExprSearch}
                            tags={state.graphUserTags}
                            canUseTags={isAuthenticated}
                            size="wide"
                            onRawInputChange={(value) => state.setTabSearch((current) => updateGraphTabDraft(current, 'expressions', value))}
                            onSelectTag={state.selectExprTag}
                            onClearTag={state.clearExprTag}
                            onClearAll={state.clearExprSearch}
                            onSubmit={state.submitExprSearch}
                          />
                        </div>
                        <ExpressionSortFilter value={state.expressionSort} onChange={state.setExpressionSort} size="wide" />
                      </>
                    )}
                    {state.activeTab === 'problems' && (
                      <>
                        <div className="min-w-0 flex-1">
                          <SearchInput
                            label="问题"
                            placeholder="搜索问题标题或规则"
                            value={state.tabSearch.drafts.problems}
                            onChange={(value) => state.setTabSearch((current) => updateGraphTabDraft(current, 'problems', value))}
                            onSubmit={() => state.setTabSearch((current) => submitGraphTabSearch(current, 'problems'))}
                            onClear={() => state.setTabSearch((current) => clearGraphTabSearch(current, 'problems'))}
                            size="wide"
                          />
                        </div>
                        <ProblemSortFilter value={state.problemSort} onChange={state.setProblemSort} size="wide" />
                      </>
                    )}
                  </div>
                )}
              </div>

              <div ref={state.rightScrollRef} className="min-h-0 flex-1 overflow-y-auto overscroll-contain list-scroll pb-6 max-[960px]:mr-0 max-[960px]:pr-0">
                <TabsContent value="expressions" keepMounted>
                  <GraphExpressionsPane
                    searchQuery={state.submittedExprFilter.keyword}
                    hasFilter={Boolean(state.submittedExprFilter.keyword || state.submittedExprFilter.exactTag || state.submittedExprFilter.tagPrefix)}
                    items={state.expressionItems}
                    total={state.expressionTotal}
                    loading={state.expressionsQuery.isLoading}
                    error={state.expressionsQuery.isError ? state.expressionsQuery.error : null}
                    hasMore={state.hasMoreExpressions}
                    isAuthenticated={isAuthenticated}
                    endRef={state.exprEndRef}
                    onRetry={() => { void state.expressionsQuery.refetch() }}
                    onHoverChange={state.setHoveredListExprUuid}
                    onOpenExpression={state.openExpressionDetail}
                    onSelectTag={isAuthenticated ? (tag) => state.selectExprTag(tag) : undefined}
                  />
                </TabsContent>

                <TabsContent value="problems" keepMounted>
                  <ProblemListTab
                    graphUuid={graph.uuid}
                    active={active && !inDetailMode && state.activeTab === 'problems'}
                    searchQuery={state.tabSearch.submitted.problems}
                    sort={state.problemSort}
                    canCreate={isAuthenticated}
                    createOpen={isAuthenticated && createProblemOpen}
                    createButtonRef={createProblemButtonRef}
                    onOpenCreate={openCreateProblem}
                    onCloseCreate={() => setCreateProblemOpen(false)}
                    onOpenProblem={(problemUuid) => { state.openProblemDetail(problemUuid) }}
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
                          nodeCount={state.expressionTotal}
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
