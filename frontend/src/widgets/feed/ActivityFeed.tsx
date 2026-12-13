import { Home, Layers } from 'lucide-react'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { getGraphActivity } from '../../entities/graph/lib/activity'
import { searchGraphs } from '../../entities/graph/lib/search'
import { GraphContextLink } from '../../entities/graph/ui/GraphContextLink'
import { getPublishedExpressions } from '../../entities/expression/lib/published'
import { sortActionsNewestFirst } from '../../entities/expression/lib/expressions'
import { sortExpressions } from '../../entities/expression/lib/sort-expressions'
import { searchActions, searchExpressions } from '../../entities/expression/lib/search'
import type { ActionDocumentMode, ActionNode } from '../../entities/expression/model/node-types'
import type { ExpressionSort } from '../../entities/expression/ui/ExpressionSortFilter'
import type { ExpressionView } from '../../entities/expression/model/types'
import { ExpressionListRow } from '../../entities/expression/ui/ExpressionListRow'
import type { Graph } from '../../entities/graph/model/types'
import type { GraphSort } from '../../entities/graph/ui/GraphSortFilter'
import type { PersonalActionView } from '../../entities/personal-action/model/types'
import type { PersonalActionSort } from '../../entities/personal-action/ui/ActionSortFilter'
import type { ProblemFeedSort, ProblemView } from '../../entities/problem/model/types'
import { ProblemListRow } from '../../entities/problem/ui/ProblemListRow'
import type { UserProfile } from '../../entities/profile/model/types'
import { rankSearchFields } from '../../shared/lib/search'
import { observeListEnd } from '../../shared/lib/useInfiniteList'
import { EmptyState } from '../../shared/ui/empty-state/EmptyState'
import { ListEnd } from '../../shared/ui/ListEnd'
import { ListSkeleton } from '../../shared/ui/ListSkeleton'
import { TabsContent, TabsList, TabsRoot, TabsTrigger } from '../../shared/ui/tabs/Tabs'
import { ExpressionPostList } from '../expression-list/ui/ExpressionPostList'
import { GraphList } from '../graphs/GraphList'
import { PersonalActionList } from '../personal-action-list/ui/PersonalActionList'
import {
  comparePersonalActionsLocally,
  compareProblemsLocally,
  emptySearchMap,
  searchConfigs,
  type ActivityDetailTab,
  type ActivityTab,
  type SearchableDetailTab,
} from './activityFeedModel'
import { ActivityFeedNav } from './ActivityFeedNav'

export type { ActivityDetailTab, ActivityTab }

type ActivityPrimaryTab = 'home' | 'content'

type ActivityFeedProps = {
  actions: ActionNode[]; allActions?: ActionNode[]; expressionItems?: ActionNode[]; actionItems?: ActionNode[]
  paperExpressions?: ExpressionView[]; personalActions?: PersonalActionView[]
  self?: boolean; users: UserProfile[]; graphs: Graph[]; authorUuids?: string[]
  graphItems?: Graph[]; problemItems?: ProblemView[]; active?: boolean; compactTabs?: boolean; remote?: boolean
  tabRequest?: { value: ActivityTab }; tab?: ActivityTab; onTabChange?: (tab: ActivityTab) => void
  submittedQueries?: Partial<Record<SearchableDetailTab, string>>; onSearchSubmit?: (tab: SearchableDetailTab, keyword: string) => void
  expressionSort?: ExpressionSort; onExpressionSortChange?: (sort: ExpressionSort) => void
  problemSort?: ProblemFeedSort; onProblemSortChange?: (sort: ProblemFeedSort) => void
  actionSort?: PersonalActionSort; onActionSortChange?: (sort: PersonalActionSort) => void
  graphSort?: GraphSort; onGraphSortChange?: (sort: GraphSort) => void
  totals?: Partial<Record<SearchableDetailTab, number>>
  expressionsLoading?: boolean; actionsLoading?: boolean; problemsLoading?: boolean; graphsLoading?: boolean
  tabErrors?: Partial<Record<SearchableDetailTab, string | null>>
  onRetryTab?: Partial<Record<SearchableDetailTab, () => void>>
  hasMore?: Partial<Record<SearchableDetailTab, boolean>>
  loadingMore?: Partial<Record<SearchableDetailTab, boolean>>
  onLoadMore?: Partial<Record<SearchableDetailTab, () => void>>
  home?: (active: boolean) => ReactNode; contentHeaderTrailing?: ReactNode
  actionCreateAction?: ReactNode; graphCreateAction?: ReactNode
  graphEmptyTitle?: string; problemEmptyTitle?: string
  onOpenNode: (node: Pick<ActionNode, 'graphUuid' | 'uuid'>, mode: ActionDocumentMode) => void
  onOpenProblem?: (graphUuid: string, problemUuid: string) => void
  onOpenGraph: (id: string) => void
}

/** Retains the public profile's two-level tabs, detail subtabs and reading positions. */
export function ActivityFeed({
  actions, allActions = actions, expressionItems, actionItems, paperExpressions, personalActions,
  self = false, users, graphs, authorUuids, graphItems, problemItems = [], active = true, compactTabs = false, remote = false,
  tabRequest, tab: controlledTab, onTabChange, submittedQueries: controlledQueries, onSearchSubmit,
  expressionSort: controlledExpressionSort, onExpressionSortChange, problemSort: controlledProblemSort, onProblemSortChange,
  actionSort: controlledActionSort, onActionSortChange, graphSort: controlledGraphSort, onGraphSortChange,
  totals, expressionsLoading = false, actionsLoading = false, problemsLoading = false, graphsLoading = false,
  tabErrors, onRetryTab, hasMore, loadingMore, onLoadMore, home, contentHeaderTrailing,
  actionCreateAction, graphCreateAction, graphEmptyTitle, problemEmptyTitle, onOpenNode, onOpenProblem, onOpenGraph,
}: ActivityFeedProps) {
  const exprEndRef = useRef<HTMLParagraphElement>(null)
  const problemEndRef = useRef<HTMLParagraphElement>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const scrollPositions = useRef<Partial<Record<ActivityTab, number>>>({})

  const [internalTab, setInternalTab] = useState<ActivityTab>(home ? 'home' : 'expressions')
  const [lastDetailTab, setLastDetailTab] = useState<ActivityDetailTab>(() => (controlledTab && controlledTab !== 'home' ? controlledTab : 'expressions'))
  const [searchDrafts, setSearchDrafts] = useState<Record<SearchableDetailTab, string>>(() => ({ ...emptySearchMap, ...controlledQueries }))
  const [internalQueries, setInternalQueries] = useState(emptySearchMap)
  const [internalExpressionSort, setInternalExpressionSort] = useState<ExpressionSort>('latest')
  const [internalProblemSort, setInternalProblemSort] = useState<ProblemFeedSort>('recent')
  const [internalActionSort, setInternalActionSort] = useState<PersonalActionSort>('latest')
  const [internalGraphSort, setInternalGraphSort] = useState<GraphSort>('activity')

  const submittedQueries = useMemo<Record<SearchableDetailTab, string>>(
    () => (controlledQueries ? { ...emptySearchMap, ...controlledQueries } : internalQueries),
    [controlledQueries, internalQueries],
  )
  const expressionSort = controlledExpressionSort ?? internalExpressionSort
  const problemSort = controlledProblemSort ?? internalProblemSort
  const actionSort = controlledActionSort ?? internalActionSort
  const graphSort = controlledGraphSort ?? internalGraphSort
  const tab = controlledTab ?? internalTab
  const detailTab: ActivityDetailTab = tab !== 'home' ? tab : (lastDetailTab === 'graphs' && !graphItems ? 'expressions' : lastDetailTab)
  const primaryTab: ActivityPrimaryTab = home && tab === 'home' ? 'home' : 'content'
  const changeTab = useCallback((next: ActivityTab) => { if (controlledTab === undefined) setInternalTab(next); onTabChange?.(next) }, [controlledTab, onTabChange])

  const resetTabScroll = (targetTab: ActivityTab) => {
    scrollPositions.current[targetTab] = 0
    if (scrollRef.current) scrollRef.current.scrollTop = 0
  }
  const submitSearch = (targetTab: SearchableDetailTab, keyword: string) => {
    const trimmed = keyword.trim()
    resetTabScroll(targetTab)
    if (controlledQueries === undefined) setInternalQueries((current) => ({ ...current, [targetTab]: trimmed }))
    onSearchSubmit?.(targetTab, trimmed)
  }

  useLayoutEffect(() => {
    if (!tabRequest) return
    if (tabRequest.value !== 'home') setLastDetailTab(tabRequest.value)
    changeTab(tabRequest.value)
  }, [tabRequest, changeTab])

  useLayoutEffect(() => {
    if (!active) return
    const frame = requestAnimationFrame(() => {
      if (scrollRef.current) scrollRef.current.scrollTop = scrollPositions.current[tab] ?? 0
    })
    return () => cancelAnimationFrame(frame)
  }, [tab, active])

  const expressionsLoadMore = onLoadMore?.expressions
  const expressionsHasMore = Boolean(hasMore?.expressions)
  const expressionsLoadingMore = Boolean(loadingMore?.expressions)
  useEffect(() => observeListEnd(
    exprEndRef.current,
    active && tab === 'expressions' && Boolean(paperExpressions) && Boolean(expressionsLoadMore) && expressionsHasMore && !expressionsLoadingMore,
    () => { expressionsLoadMore?.() },
  ), [active, tab, paperExpressions, expressionsHasMore, expressionsLoadingMore, expressionsLoadMore])

  const problemsLoadMore = onLoadMore?.problems
  const problemsHasMore = Boolean(hasMore?.problems)
  const problemsLoadingMore = Boolean(loadingMore?.problems)
  useEffect(() => observeListEnd(
    problemEndRef.current,
    active && tab === 'problems' && Boolean(problemsLoadMore) && problemsHasMore && !problemsLoadingMore,
    () => { problemsLoadMore?.() },
  ), [active, tab, problemsHasMore, problemsLoadingMore, problemsLoadMore])

  const switchTab = (value: ActivityTab) => {
    if (value === tab) return
    if (scrollRef.current) scrollPositions.current[tab] = scrollRef.current.scrollTop
    if (value !== 'home') setLastDetailTab(value)
    changeTab(value)
  }
  const switchPrimaryTab = (value: string) => {
    if (value === 'home') switchTab('home')
    else if (value === 'content') switchTab(detailTab)
  }

  const expressions = useMemo(
    () => remote ? (expressionItems ?? actions) : getPublishedExpressions(allActions, authorUuids).filter((node) => actions.some((action) => action.uuid === node.uuid)),
    [remote, expressionItems, allActions, authorUuids, actions],
  )
  const facts = useMemo(
    () => remote ? (actionItems ?? actions) : sortActionsNewestFirst(actions.filter((node) => !authorUuids || authorUuids.includes(node.authorUuid))),
    [remote, actionItems, actions, authorUuids],
  )
  const visibleExpressions = useMemo(() => {
    if (remote) return expressions
    const filtered = submittedQueries.expressions ? searchExpressions(expressions, allActions, submittedQueries.expressions) : expressions
    return sortExpressions(filtered, allActions, expressionSort)
  }, [remote, allActions, expressions, submittedQueries.expressions, expressionSort])
  const visibleFacts = useMemo(
    () => remote ? facts : (submittedQueries.actions ? searchActions(facts, submittedQueries.actions) : facts),
    [remote, facts, submittedQueries.actions],
  )
  const visiblePersonalActions = useMemo(() => {
    if (!personalActions) return undefined
    return remote ? personalActions : [...personalActions].sort((a, b) => comparePersonalActionsLocally(a, b, actionSort))
  }, [remote, personalActions, actionSort])
  const visibleGraphActivities = useMemo(() => {
    if (!graphItems) return undefined
    const filtered = remote ? graphItems : (submittedQueries.graphs ? searchGraphs(graphItems, submittedQueries.graphs) : graphItems)
    const activities = filtered.map((graph) => getGraphActivity(graph, allActions))
    if (remote) return activities
    return graphSort === 'participants'
      ? [...activities].sort((a, b) => b.participantCount - a.participantCount || Date.parse(b.lastActionAt ?? '') - Date.parse(a.lastActionAt ?? ''))
      : [...activities].sort((a, b) => Date.parse(b.lastActionAt ?? '') - Date.parse(a.lastActionAt ?? ''))
  }, [remote, graphItems, submittedQueries.graphs, allActions, graphSort])
  const visibleProblems = useMemo(() => {
    if (remote) return problemItems
    const query = submittedQueries.problems
    if (!query) return [...problemItems].sort((a, b) => compareProblemsLocally(a, b, problemSort))
    return problemItems
      .map((item) => ({ item, rank: rankSearchFields([item.title], [item.ruleText], query) }))
      .filter((entry) => entry.rank !== -1)
      .sort((a, b) => a.rank - b.rank || compareProblemsLocally(a.item, b.item, problemSort))
      .map((entry) => entry.item)
  }, [remote, problemItems, submittedQueries.problems, problemSort])

  const context = (node: ActionNode) => <GraphContextLink id={node.graphUuid} title={graphs.find((graph) => graph.uuid === node.graphUuid)?.title} onOpen={onOpenGraph} />
  const handleOpenProblem = (graphUuid: string, problemUuid: string) => {
    if (onOpenProblem) { onOpenProblem(graphUuid, problemUuid); return }
    window.location.hash = 'problem?' + new URLSearchParams({ graphUuid, problemUuid }).toString()
  }

  const expressionTotal = remote ? (totals?.expressions ?? (paperExpressions ? paperExpressions.length : visibleExpressions.length)) : visibleExpressions.length
  const problemTotal = remote ? (totals?.problems ?? visibleProblems.length) : visibleProblems.length
  const actionTotal = remote ? (totals?.actions ?? (personalActions ? personalActions.length : visibleFacts.length)) : visibleFacts.length
  const graphTotal = remote ? (totals?.graphs ?? visibleGraphActivities?.length ?? 0) : (visibleGraphActivities?.length ?? 0)

  const renderTabError = (targetTab: SearchableDetailTab) => {
    const message = tabErrors?.[targetTab]
    if (!message) return null
    const retry = onRetryTab?.[targetTab]
    return (
      <EmptyState
        compact
        title="加载失败"
        description={message}
        action={retry ? <button type="button" className="quiet-button mt-1 text-xs" onClick={retry}>重新加载</button> : undefined}
      />
    )
  }

  const detailNav = (
    <ActivityFeedNav
      detailTab={detailTab}
      showGraphsTab={Boolean(graphItems)}
      searchDraft={searchDrafts[detailTab]}
      expressionSort={expressionSort}
      problemSort={problemSort}
      actionSort={actionSort}
      graphSort={graphSort}
      actionCreateAction={actionCreateAction}
      graphCreateAction={graphCreateAction}
      onSwitchTab={switchTab}
      onSearchDraftChange={(next) => setSearchDrafts((current) => ({ ...current, [detailTab]: next }))}
      onSearchSubmit={submitSearch}
      onExpressionSortChange={(next) => { resetTabScroll('expressions'); if (controlledExpressionSort === undefined) setInternalExpressionSort(next); onExpressionSortChange?.(next) }}
      onProblemSortChange={(next) => { resetTabScroll('problems'); if (controlledProblemSort === undefined) setInternalProblemSort(next); onProblemSortChange?.(next) }}
      onActionSortChange={(next) => { resetTabScroll('actions'); if (controlledActionSort === undefined) setInternalActionSort(next); onActionSortChange?.(next) }}
      onGraphSortChange={(next) => { resetTabScroll('graphs'); if (controlledGraphSort === undefined) setInternalGraphSort(next); onGraphSortChange?.(next) }}
    />
  )

  const detailPanels = (
    <>
      <div hidden={detailTab !== 'expressions'}>
        {submittedQueries.expressions && !expressionsLoading && !tabErrors?.expressions && <p className="pt-2 text-xs leading-5 text-muted">找到 {expressionTotal} {searchConfigs.expressions.unit}{searchConfigs.expressions.label}</p>}
        {expressionsLoading ? <div className="pt-4"><ListSkeleton rows={3} /></div> : tabErrors?.expressions ? renderTabError('expressions') : paperExpressions ? (
          paperExpressions.length === 0 ? (
            submittedQueries.expressions ? <EmptyState compact title="没有找到匹配的观点" description="换个关键词试试" /> : <EmptyState title="还没有发布过观点" />
          ) : (
            <div className="min-w-0">
              <section className="divide-y divide-line/60">
                {paperExpressions.map((expr) => (
                  <ExpressionListRow key={expr.uuid} expression={expr} searchQuery={submittedQueries.expressions} onOpen={(item) => onOpenNode({ graphUuid: item.graphUuid, uuid: item.uuid }, 'expression')} onOpenGraph={onOpenGraph} />
                ))}
              </section>
              {expressionsLoadMore && <ListEnd ref={exprEndRef} hasMore={expressionsHasMore} className="py-7" />}
            </div>
          )
        ) : (
          <ExpressionPostList nodes={visibleExpressions} actions={allActions} users={users} mode="expression" searchQuery={submittedQueries.expressions} infinite active={active && tab === 'expressions'} hasMore={hasMore?.expressions} loadingMore={loadingMore?.expressions} onLoadMore={onLoadMore?.expressions} onExplore={onOpenNode} renderContext={context} />
        )}
      </div>
      <div hidden={detailTab !== 'problems'}>
        {submittedQueries.problems && !problemsLoading && !tabErrors?.problems && <p className="pt-2 text-xs leading-5 text-muted">找到 {problemTotal} {searchConfigs.problems.unit}{searchConfigs.problems.label}</p>}
        {problemsLoading ? <div className="pt-4"><ListSkeleton rows={3} /></div> : tabErrors?.problems ? renderTabError('problems') : !visibleProblems.length ? (
          submittedQueries.problems ? <EmptyState compact title="没有找到匹配的问题" description="换个关键词试试" /> : <EmptyState title={problemEmptyTitle ?? '还没有发起过问题'} />
        ) : (
          <div className="min-w-0">
            <section className="divide-y divide-line/60">
              {visibleProblems.map((problem) => (
                <ProblemListRow key={problem.uuid} problem={problem} searchQuery={submittedQueries.problems} onOpen={() => handleOpenProblem(problem.graphUuid, problem.uuid)} onOpenGraph={onOpenGraph} />
              ))}
            </section>
            {problemsLoadMore && <ListEnd ref={problemEndRef} hasMore={problemsHasMore} className="py-7" />}
          </div>
        )}
      </div>
      <div hidden={detailTab !== 'actions'}>
        {submittedQueries.actions && !actionsLoading && !tabErrors?.actions && <p className="pt-2 text-xs leading-5 text-muted">找到 {actionTotal} {searchConfigs.actions.unit}{searchConfigs.actions.label}</p>}
        {actionsLoading ? <div className="pt-4"><ListSkeleton rows={3} /></div> : tabErrors?.actions ? renderTabError('actions') : visiblePersonalActions ? (
          <PersonalActionList items={visiblePersonalActions} self={self} searchQuery={submittedQueries.actions} active={active && tab === 'actions'} hasMore={Boolean(hasMore?.actions)} loadingMore={Boolean(loadingMore?.actions)} onLoadMore={onLoadMore?.actions} />
        ) : (
          <ExpressionPostList nodes={visibleFacts} actions={allActions} users={users} mode="objective" searchQuery={submittedQueries.actions} infinite active={active && tab === 'actions'} hasMore={hasMore?.actions} loadingMore={loadingMore?.actions} onLoadMore={onLoadMore?.actions} onExplore={onOpenNode} renderContext={context} />
        )}
      </div>
      {visibleGraphActivities && (
        <div hidden={detailTab !== 'graphs'}>
          {submittedQueries.graphs && !graphsLoading && !tabErrors?.graphs && <p className="pt-3 text-xs leading-5 text-muted">找到 {graphTotal} {searchConfigs.graphs.unit}{searchConfigs.graphs.label}</p>}
          {graphsLoading ? <div className="pt-4"><ListSkeleton rows={3} /></div> : tabErrors?.graphs ? renderTabError('graphs') : graphEmptyTitle && !visibleGraphActivities.length && !submittedQueries.graphs ? (
            <EmptyState title={graphEmptyTitle} />
          ) : (
            <GraphList items={visibleGraphActivities} searchQuery={submittedQueries.graphs} onOpen={onOpenGraph} infinite active={active && tab === 'graphs'} hasMore={hasMore?.graphs} loadingMore={hasMore?.graphs ? loadingMore?.graphs : false} onLoadMore={onLoadMore?.graphs} />
          )}
        </div>
      )}
    </>
  )

  if (!home) {
    return (
      <div className="flex min-h-0 flex-1 flex-col overflow-y-clip [overflow-anchor:none] max-[800px]:h-auto max-[800px]:overflow-visible">
        <div className={`shrink-0 bg-paper ${compactTabs ? '' : 'pt-[23px]'}`}>{detailNav}</div>
        <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto overscroll-contain list-scroll pb-16 max-[800px]:mr-0 max-[800px]:overflow-visible max-[800px]:pr-0">
          {detailPanels}
        </div>
      </div>
    )
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-clip [overflow-anchor:none] max-[800px]:h-auto max-[800px]:overflow-visible">
      <TabsRoot value={primaryTab} onValueChange={switchPrimaryTab} className="flex min-h-0 flex-1 flex-col overflow-y-clip max-[800px]:overflow-visible">
        <div className={`shrink-0 bg-paper ${compactTabs ? '' : 'pt-[23px]'} ${primaryTab === 'home' ? 'pb-1.5' : ''}`}>
          <div className="flex items-center justify-between gap-4">
            <TabsList showDivider={false} compact>
              <TabsTrigger value="home" compact={compactTabs}><span className="inline-flex items-center gap-1.5"><Home size={16} />主页</span></TabsTrigger>
              <TabsTrigger value="content" compact={compactTabs}><span className="inline-flex items-center gap-1.5"><Layers size={16} />内容</span></TabsTrigger>
            </TabsList>
            {primaryTab === 'content' && contentHeaderTrailing}
          </div>
          {primaryTab === 'content' && detailNav}
        </div>
        <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto overscroll-contain list-scroll pb-16 max-[800px]:mr-0 max-[800px]:overflow-visible max-[800px]:pr-0">
          <TabsContent value="home" keepMounted>{home(active && tab === 'home')}</TabsContent>
          <TabsContent value="content" keepMounted>{detailPanels}</TabsContent>
        </div>
      </TabsRoot>
    </div>
  )
}
