import { MessageCircle, PenLine, Plus, Settings2, Sparkles, Target } from 'lucide-react'
import { type CSSProperties, type ReactNode, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useInfiniteQuery } from '@tanstack/react-query'
import type { ActionDocumentMode, ActionNode, BranchMode } from '../../../entities/action/model/types'
import { ExpressionSortFilter, type ExpressionSort } from '../../../entities/action/ui/ExpressionSortFilter'
import { expressionKeys, readGraphExpressions } from '../../../entities/expression/api/expressions'
import type { ExpressionDetailView } from '../../../entities/expression/model/types'
import { ExpressionListRow } from '../../../entities/expression/ui/ExpressionListRow'
import type { Graph } from '../../../entities/graph/model/types'
import { GraphHeader } from '../../../entities/graph/ui/GraphHeader'
import type { ProblemFeedSort } from '../../../entities/problem/model/types'
import { ProblemSortFilter } from '../../../entities/problem/ui/ProblemSortFilter'
import type { UserProfile } from '../../../entities/profile/model/types'
import { FollowButton } from '../../../features/follow/ui/FollowButton'
import { DeleteGraph } from '../../../features/graph/ui/DeleteGraph'
import { GraphSettingsPanel } from '../../../features/graph/ui/GraphSettingsPanel'
import { firstLevelPageCache } from '../../../shared/lib/query-cache'
import { getRetainedTabScrollTop } from '../../../shared/lib/tab-scroll'
import { observeListEnd } from '../../../shared/lib/useInfiniteList'
import { EmptyState } from '../../../shared/ui/empty-state/EmptyState'
import { ListEnd } from '../../../shared/ui/ListEnd'
import { ListSkeleton } from '../../../shared/ui/ListSkeleton'
import { SearchInput } from '../../../shared/ui/SearchInput'
import { TabsContent, TabsList, TabsRoot, TabsTrigger } from '../../../shared/ui/tabs/Tabs'
import { CitationNetworkModal } from '../../citation-network/ui/CitationNetworkModal'
import { ExpressionComposerModal } from '../../expression-composer/ui/ExpressionComposerModal'
import { ExpressionDetailModal } from '../../expression-detail/ui/ExpressionDetailModal'
import { GraphDetailsAside } from '../../graph-details/ui/GraphDetailsAside'
import { ProblemListTab } from '../../problem-list/ui/ProblemListTab'
import {
  clearGraphTabSearch,
  createGraphTabSearchState,
  submitGraphTabSearch,
  updateGraphTabDraft,
} from '../lib/tab-search'

/** 图详情接收业务数据及应用层回调；界面不直接组装底层基础设施。 */
export type GraphDetailProps = {
  graph: Graph
  active?: boolean
  externalFocus?: { requestId: string } & ({ nodeUuid: string; mode: ActionDocumentMode } | { referenceUuid: string })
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
  onOpenProblem?: (problemUuid: string) => void
  onRequireLogin?: () => void
}

type GraphTab = 'expressions' | 'problems' | 'settings'

const listLayoutClass = 'grid grid-cols-[minmax(0,1fr)_220px] items-start gap-7 max-[800px]:grid-cols-1'

type GraphSidebarProps = {
  graph: Graph
  participantUuids: string[]
  users: UserProfile[]
}

function GraphListPanel({ children, ...sidebar }: GraphSidebarProps & { children: ReactNode }) {
  return (
    <div className="mt-2">
      <div className={listLayoutClass}>
        <div className="min-w-0">{children}</div>
        <div className="sticky top-[var(--graph-sticky-top)] max-[800px]:static">
          <GraphDetailsAside
            description={sidebar.graph.description}
            descriptionMarkdown={sidebar.graph.descriptionMarkdown ?? false}
            createdAt={sidebar.graph.createdAt}
            participantUuids={sidebar.participantUuids}
            users={sidebar.users}
          />
        </div>
      </div>
    </div>
  )
}

/** 期刊式图详情：收敛为「表达 | 问题 | 设置」，顶部提供「写表达」「发起问题」「探索」引文画布入口。 */
export function GraphDetail({
  graph,
  active = true,
  externalFocus,
  currentUserUuid,
  users,
  onUpdateGraph,
  onDeleteGraph,
  following,
  onSetGraphFollow,
  onOpenProblem,
  onRequireLogin,
}: GraphDetailProps) {
  const handledExternalFocus = useRef<string | undefined>(undefined)
  const navAnchorRef = useRef<HTMLDivElement>(null)
  const headerRef = useRef<HTMLDivElement>(null)
  const createProblemButtonRef = useRef<HTMLButtonElement>(null)
  const exprEndRef = useRef<HTMLParagraphElement>(null)
  const [headerHeight, setHeaderHeight] = useState(104)
  const tabScroll = useRef<Partial<Record<GraphTab, number>>>({})
  const pendingScroll = useRef<number | undefined>(undefined)
  const lastTab = useRef<GraphTab>('expressions')
  const wasActive = useRef(active)
  const leavingPage = useRef(false)

  const [activeTab, setActiveTab] = useState<GraphTab>('expressions')
  const [createProblemOpen, setCreateProblemOpen] = useState(false)
  const [exploreOpen, setExploreOpen] = useState(false)
  const [composerOpen, setComposerOpen] = useState(false)
  const [revisingDetail, setRevisingDetail] = useState<ExpressionDetailView | null>(null)
  const [readingExprUuid, setReadingExprUuid] = useState<string | null>(null)
  const [tabSearch, setTabSearch] = useState(createGraphTabSearchState)
  const [expressionSort, setExpressionSort] = useState<ExpressionSort>('latest')
  const [problemSort, setProblemSort] = useState<ProblemFeedSort>('recent')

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

  const {
    hasNextPage: hasMoreExpressions,
    isFetchingNextPage: fetchingMoreExpressions,
    fetchNextPage: fetchMoreExpressions,
  } = expressionsQuery

  useEffect(() => observeListEnd(
    exprEndRef.current,
    active && activeTab === 'expressions' && Boolean(hasMoreExpressions) && !fetchingMoreExpressions,
    () => { void fetchMoreExpressions() },
  ), [active, activeTab, hasMoreExpressions, fetchingMoreExpressions, fetchMoreExpressions])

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

  const expressionTotal = expressionsQuery.data?.pages[0]?.total ?? graph.expressionCount ?? expressionItems.length
  const participantUuids = useMemo(() => {
    const ids = new Set<string>(graph.participantUuids ?? [])
    for (const item of expressionItems) ids.add(item.authorUuid)
    return [...ids]
  }, [graph.participantUuids, expressionItems])
  const canEditGraph = graph.ownerUuid === currentUserUuid
  const isParticipant = canEditGraph || participantUuids.includes(currentUserUuid)
  const canAccessSettings = canEditGraph || isParticipant
  const deletionDisabledReason = canEditGraph && expressionTotal === 0 ? undefined : (canEditGraph ? '当前图下已有表达，暂不可删除' : '仅图主可删除行动图')

  const rememberTabScroll = useCallback((tab: GraphTab = activeTab) => {
    tabScroll.current[tab] = window.scrollY
  }, [activeTab])

  const switchTab = (tab: GraphTab) => {
    if (tab === activeTab) return
    const currentTop = window.scrollY
    tabScroll.current[activeTab] = currentTop
    const navTop = navAnchorRef.current ? navAnchorRef.current.getBoundingClientRect().top + currentTop : currentTop
    pendingScroll.current = getRetainedTabScrollTop(tabScroll.current[tab], currentTop, navTop)
    setActiveTab(tab)
  }

  useLayoutEffect(() => {
    if (!active) {
      if (wasActive.current && !leavingPage.current) rememberTabScroll()
      wasActive.current = false
      return
    }
    const returning = !wasActive.current
    wasActive.current = true
    leavingPage.current = false
    if (lastTab.current === activeTab && !returning) return
    lastTab.current = activeTab
    const targetTop = pendingScroll.current ?? (returning ? tabScroll.current[activeTab] : undefined)
    pendingScroll.current = undefined
    if (targetTop !== undefined) window.scrollTo({ top: targetTop, behavior: 'instant' })
  }, [activeTab, active, rememberTabScroll])

  useLayoutEffect(() => {
    if (!active || !externalFocus || externalFocus.requestId === handledExternalFocus.current) return
    handledExternalFocus.current = externalFocus.requestId
    if ('nodeUuid' in externalFocus) {
      setReadingExprUuid(externalFocus.nodeUuid)
    } else {
      setExploreOpen(true)
    }
  }, [active, externalFocus])

  useLayoutEffect(() => {
    const element = headerRef.current
    if (!element) return
    const update = () => setHeaderHeight(element.getBoundingClientRect().height)
    update()
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', update)
      return () => window.removeEventListener('resize', update)
    }
    const observer = new ResizeObserver(update)
    observer.observe(element)
    window.addEventListener('resize', update)
    return () => { observer.disconnect(); window.removeEventListener('resize', update) }
  }, [activeTab])

  const rememberPagePosition = () => {
    rememberTabScroll()
    leavingPage.current = true
  }

  const openWriteExpression = () => {
    if (!currentUserUuid) {
      onRequireLogin?.()
      return
    }
    setRevisingDetail(null)
    setComposerOpen(true)
  }

  const openCreateProblem = () => {
    if (!currentUserUuid) {
      onRequireLogin?.()
      return
    }
    setCreateProblemOpen(true)
  }

  return (
    <section
      className="max-w-[1000px] pt-0 pb-20 max-[700px]:pt-7"
      style={{ '--graph-sticky-top': `${headerHeight + 4}px` } as CSSProperties}
      onClickCapture={(event) => {
        const link = event.target instanceof Element ? event.target.closest('a') : null
        if (link?.getAttribute('href')?.startsWith('#profile?')) rememberPagePosition()
      }}
    >
      <GraphHeader
        graph={graph}
        participantCount={participantUuids.length}
        expressionCount={expressionTotal}
        citationCount={expressionItems.reduce((sum, item) => sum + item.citationCount, 0)}
        actionCount={graph.actionCount ?? 0}
        lastActionAt={expressionItems[0]?.createdAt ?? graph.lastActionAt}
        actions={(
          <div className="flex items-center gap-2">
            <FollowButton kind="graph" name={graph.title} following={following} onChange={(next) => onSetGraphFollow(graph.uuid, next)} />
          </div>
        )}
      />

      <TabsRoot value={activeTab} onValueChange={(value) => switchTab(value as GraphTab)}>
        <div ref={navAnchorRef} className="mt-[23px]" />
        <div ref={headerRef} className="sticky top-0 z-20 bg-paper pb-3">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0 flex-1">
              <TabsList flush showDivider={false}>
                <TabsTrigger value="expressions">
                  <span className="inline-flex items-center gap-1.5"><MessageCircle size={16} />表达</span>
                </TabsTrigger>
                <TabsTrigger value="problems">
                  <span className="inline-flex items-center gap-1.5"><Target size={16} />问题</span>
                </TabsTrigger>
                {canAccessSettings && (
                  <TabsTrigger value="settings">
                    <span className="inline-flex items-center gap-1.5"><Settings2 size={16} />设置</span>
                  </TabsTrigger>
                )}
              </TabsList>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                title="结合个人行动依据与本图他人引用，与固定 AI 对话生成新表达"
                onClick={openWriteExpression}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-signal px-3 py-1.5 text-xs font-medium text-white transition hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal"
              >
                <PenLine size={13} />
                写表达
              </button>
              <button
                ref={createProblemButtonRef}
                type="button"
                title="在这张行动图下发起新问题"
                onClick={openCreateProblem}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-line bg-surface px-3 py-1.5 text-xs font-medium text-ink transition hover:border-signal/45 hover:text-signal focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal"
              >
                <Plus size={14} />
                发起问题
              </button>
              <button
                type="button"
                title="打开悬浮引文画布探索表达引用关系"
                onClick={() => setExploreOpen(true)}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-signal/35 bg-signal-soft px-3 py-1.5 text-xs font-medium text-signal transition hover:border-signal hover:bg-signal hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal"
              >
                <Sparkles size={14} />
                探索
              </button>
            </div>
          </div>

          {(activeTab === 'expressions' || activeTab === 'problems') && (
            <div className="mt-3 grid grid-cols-[minmax(0,1fr)_220px] gap-7 max-[800px]:grid-cols-1">
              <div className="flex flex-wrap items-center gap-2.5">
                {activeTab === 'expressions' && (
                  <>
                    <div className="min-w-0 flex-1">
                      <SearchInput
                        label="表达"
                        placeholder="搜索表达标题或正文"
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
            </div>
          )}
        </div>

        <TabsContent value="expressions" keepMounted>
          <GraphListPanel graph={graph} participantUuids={participantUuids} users={users}>
            {tabSearch.submitted.expressions && !expressionsQuery.isLoading && (
              <p className="pb-2 text-xs leading-5 text-muted">找到 {expressionTotal} 条表达</p>
            )}
            {expressionsQuery.isLoading ? (
              <div className="pt-4"><ListSkeleton rows={3} /></div>
            ) : expressionItems.length === 0 ? (
              tabSearch.submitted.expressions ? (
                <EmptyState compact title="没有找到匹配的表达" description="换个关键词试试" />
              ) : (
                <EmptyState title="这张图还没有发布表达" description="点击右上角「写表达」，选用你的个人行动依据与固定 AI 对话生成第一篇表达。" />
              )
            ) : (
              <div className="min-w-0">
                <section className="divide-y divide-line/60">
                  {expressionItems.map((expr) => (
                    <ExpressionListRow
                      key={expr.uuid}
                      expression={expr}
                      searchQuery={tabSearch.submitted.expressions}
                      showGraphLink={false}
                      onOpen={(item) => setReadingExprUuid(item.uuid)}
                    />
                  ))}
                </section>
                <ListEnd ref={exprEndRef} hasMore={Boolean(hasMoreExpressions)} className="py-7" />
              </div>
            )}
          </GraphListPanel>
        </TabsContent>

        <TabsContent value="problems" keepMounted>
          <GraphListPanel graph={graph} participantUuids={participantUuids} users={users}>
            <ProblemListTab
              graphUuid={graph.uuid}
              active={active && activeTab === 'problems'}
              searchQuery={tabSearch.submitted.problems}
              sort={problemSort}
              createOpen={createProblemOpen}
              createButtonRef={createProblemButtonRef}
              onOpenCreate={openCreateProblem}
              onCloseCreate={() => setCreateProblemOpen(false)}
              onOpenProblem={(problemUuid) => {
                rememberPagePosition()
                onOpenProblem?.(problemUuid)
              }}
            />
          </GraphListPanel>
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
      </TabsRoot>

      {active && exploreOpen && (
        <CitationNetworkModal
          open
          graphUuid={graph.uuid}
          graphTitle={graph.title}
          onClose={() => setExploreOpen(false)}
          onOpenExpression={(uuid) => {
            setExploreOpen(false)
            setReadingExprUuid(uuid)
          }}
          onWriteExpression={openWriteExpression}
        />
      )}

      {readingExprUuid && (
        <ExpressionDetailModal
          expressionUuid={readingExprUuid}
          currentUserUuid={currentUserUuid}
          onClose={() => setReadingExprUuid(null)}
          onOpenExpression={(uuid) => setReadingExprUuid(uuid)}
          onRevise={(detail) => {
            setReadingExprUuid(null)
            setRevisingDetail(detail)
            setComposerOpen(true)
          }}
        />
      )}

      {composerOpen && (
        <ExpressionComposerModal
          open
          graph={graph}
          currentUserUuid={currentUserUuid}
          revising={revisingDetail}
          onOpenChange={setComposerOpen}
          onPublished={(saved) => setReadingExprUuid(saved.uuid)}
        />
      )}
    </section>
  )
}
