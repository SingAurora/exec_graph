import { Footprints, Home, Layers, MessageCircle, Network, Target } from 'lucide-react'
import { useCallback, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { getGraphActivity } from '../../entities/graph/lib/activity'
import { searchGraphs } from '../../entities/graph/lib/search'
import { GraphContextLink } from '../../entities/graph/ui/GraphContextLink'
import { getPublishedExpressions } from '../../entities/action/lib/published'
import { sortActionsNewestFirst } from '../../entities/action/lib/expressions'
import { sortExpressions } from '../../entities/action/lib/sort-expressions'
import { searchActions, searchExpressions } from '../../entities/action/lib/search'
import type { ActionDocumentMode, ActionNode } from '../../entities/action/model/types'
import { ExpressionSortFilter, type ExpressionSort } from '../../entities/action/ui/ExpressionSortFilter'
import type { Graph } from '../../entities/graph/model/types'
import type { ProblemView } from '../../entities/problem/model/types'
import { ProblemListRow } from '../../entities/problem/ui/ProblemListRow'
import type { UserProfile } from '../../entities/profile/model/types'
import { rankSearchFields } from '../../shared/lib/search'
import { EmptyState } from '../../shared/ui/empty-state/EmptyState'
import { ListSkeleton } from '../../shared/ui/ListSkeleton'
import { SearchInput } from '../../shared/ui/SearchInput'
import { TabsContent, TabsList, TabsRoot, TabsTrigger } from '../../shared/ui/tabs/Tabs'
import { ActionPostList } from '../action-posts/ui/ActionPostList'
import { GraphList } from '../graphs/GraphList'
import { getRetainedTabScrollTop } from '../../shared/lib/tab-scroll'

export type ActivityTab = 'home' | 'expressions' | 'problems' | 'actions' | 'graphs'

type ActivityPrimaryTab = 'home' | 'content'
type ActivityDetailTab = Exclude<ActivityTab, 'home'>
type SearchableDetailTab = ActivityDetailTab

const detailTabs: Array<{ value: ActivityDetailTab; label: string; icon: typeof MessageCircle }> = [
  { value: 'expressions', label: '表达', icon: MessageCircle },
  { value: 'problems', label: '问题', icon: Target },
  { value: 'actions', label: '行动', icon: Footprints },
  { value: 'graphs', label: '图', icon: Network },
]

const searchConfigs: Record<SearchableDetailTab, { label: string; placeholder: string; unit: string }> = {
  expressions: { label: '表达', placeholder: '搜索表达标题或正文', unit: '条' },
  problems: { label: '问题', placeholder: '搜索问题标题或规则', unit: '个' },
  actions: { label: '行动', placeholder: '搜索行动正文或节点编号', unit: '条' },
  graphs: { label: '图', placeholder: '搜索图名称或简介', unit: '个' },
}

const emptySearchMap: Record<SearchableDetailTab, string> = {
  expressions: '',
  problems: '',
  actions: '',
  graphs: '',
}

/** Retains the public profile's two-level tabs, detail subtabs and reading positions. */
export function ActivityFeed({ actions, allActions = actions, users, graphs, authorUuids, graphItems, problemItems = [], active = true, compactTabs = false, tabRequest, tab: controlledTab, onTabChange, problemsLoading = false, graphsLoading = false, home, contentHeaderTrailing, graphCreateAction, graphEmptyTitle, problemEmptyTitle, onOpenNode, onOpenProblem, onOpenGraph }: {
  actions: ActionNode[]; allActions?: ActionNode[]; users: UserProfile[]; graphs: Graph[]; authorUuids?: string[]
  graphItems?: Graph[]; problemItems?: ProblemView[]; active?: boolean; compactTabs?: boolean
  tabRequest?: { value: ActivityTab }
  tab?: ActivityTab
  onTabChange?: (tab: ActivityTab) => void
  problemsLoading?: boolean
  graphsLoading?: boolean
  home?: (active: boolean) => ReactNode
  contentHeaderTrailing?: ReactNode
  graphCreateAction?: ReactNode
  graphEmptyTitle?: string
  problemEmptyTitle?: string
  onOpenNode: (node: ActionNode, mode: ActionDocumentMode) => void
  onOpenProblem?: (graphUuid: string, problemUuid: string) => void
  onOpenGraph: (id: string) => void

}) {
  const [internalTab, setInternalTab] = useState<ActivityTab>(home ? 'home' : 'expressions')
  const [lastDetailTab, setLastDetailTab] = useState<ActivityDetailTab>(() => (controlledTab && controlledTab !== 'home' ? controlledTab : 'expressions'))
  const [searchDrafts, setSearchDrafts] = useState(emptySearchMap)
  const [submittedQueries, setSubmittedQueries] = useState(emptySearchMap)
  const [expressionSort, setExpressionSort] = useState<ExpressionSort>('latest')
  const tab = controlledTab ?? internalTab
  const detailTab: ActivityDetailTab = tab !== 'home' ? tab : (lastDetailTab === 'graphs' && !graphItems ? 'expressions' : lastDetailTab)
  const primaryTab: ActivityPrimaryTab = home && tab === 'home' ? 'home' : 'content'
  const changeTab = useCallback((next: ActivityTab) => { if (controlledTab === undefined) setInternalTab(next); onTabChange?.(next) }, [controlledTab, onTabChange])
  const contentRef = useRef<HTMLDivElement>(null)
  const navigationRef = useRef<HTMLDivElement>(null)
  const pendingScroll = useRef<number | undefined>(undefined)
  useLayoutEffect(() => {
    if (!tabRequest) return
    pendingScroll.current = undefined
    if (tabRequest.value !== 'home') setLastDetailTab(tabRequest.value)
    changeTab(tabRequest.value)
  }, [tabRequest, changeTab])
  const scrollPositions = useRef<Partial<Record<ActivityTab, number>>>({})
  useLayoutEffect(() => {
    if (!active || pendingScroll.current === undefined) return
    const top = pendingScroll.current
    pendingScroll.current = undefined
    // Restore after the new panel is laid out, before the browser paints its changed height.
    window.scrollTo({ top, behavior: 'instant' })
  }, [tab, active])
  const navigationTop = () => {
    const content = contentRef.current
    const navigation = navigationRef.current
    const margin = navigation ? parseFloat(window.getComputedStyle(navigation).marginTop) || 0 : 0
    return content ? content.getBoundingClientRect().top + window.scrollY + margin : window.scrollY
  }
  const switchTab = (value: ActivityTab) => {
    if (value === tab) return
    const currentTop = window.scrollY
    scrollPositions.current[tab] = currentTop
    pendingScroll.current = getRetainedTabScrollTop(scrollPositions.current[value], currentTop, navigationTop())
    if (value !== 'home') setLastDetailTab(value)
    changeTab(value)
  }
  const switchPrimaryTab = (value: string) => {
    if (value === 'home') {
      switchTab('home')
      return
    }
    if (value === 'content') switchTab(detailTab)
  }
  const expressions = useMemo(
    () => getPublishedExpressions(allActions, authorUuids).filter((node) => actions.some((action) => action.uuid === node.uuid)),
    [allActions, authorUuids, actions],
  )
  const facts = useMemo(
    () => sortActionsNewestFirst(actions.filter((node) => !authorUuids || authorUuids.includes(node.authorUuid))),
    [actions, authorUuids],
  )
  const visibleExpressions = useMemo(() => {
    const filtered = submittedQueries.expressions ? searchExpressions(expressions, allActions, submittedQueries.expressions) : expressions
    return sortExpressions(filtered, allActions, expressionSort)
  }, [allActions, expressions, submittedQueries.expressions, expressionSort])
  const visibleFacts = useMemo(
    () => submittedQueries.actions ? searchActions(facts, submittedQueries.actions) : facts,
    [facts, submittedQueries.actions],
  )
  const visibleGraphs = useMemo(
    () => graphItems ? (submittedQueries.graphs ? searchGraphs(graphItems, submittedQueries.graphs) : graphItems) : undefined,
    [graphItems, submittedQueries.graphs],
  )
  const visibleProblems = useMemo(() => {
    const query = submittedQueries.problems
    if (!query) return problemItems
    return problemItems
      .map((item) => ({
        item,
        rank: rankSearchFields([item.title], [item.ruleText, item.graphTitle ?? ''], query),
      }))
      .filter((entry) => entry.rank !== -1)
      .sort((a, b) => a.rank - b.rank)
      .map((entry) => entry.item)
  }, [problemItems, submittedQueries.problems])
  const context = (node: ActionNode) => <GraphContextLink id={node.graphUuid} title={graphs.find((graph) => graph.uuid === node.graphUuid)?.title} onOpen={onOpenGraph} />
  const handleOpenProblem = (graphUuid: string, problemUuid: string) => {
    if (onOpenProblem) {
      onOpenProblem(graphUuid, problemUuid)
      return
    }
    window.location.hash = 'problem?' + new URLSearchParams({ graphUuid, problemUuid }).toString()
  }
  const visibleDetailTabs = detailTabs.filter(({ value }) => value !== 'graphs' || Boolean(graphItems))
  const activeSearchConfig = searchConfigs[detailTab]
  const showGraphTools = detailTab === 'graphs' && Boolean(graphCreateAction)
  const detailSearch = (
    <SearchInput
      label={activeSearchConfig.label}
      placeholder={activeSearchConfig.placeholder}
      value={searchDrafts[detailTab]}
      size="wide"
      onChange={(next) => setSearchDrafts((current) => ({ ...current, [detailTab]: next }))}
      onSubmit={() => setSubmittedQueries((current) => ({ ...current, [detailTab]: searchDrafts[detailTab].trim() }))}
      onClear={() => {
        setSearchDrafts((current) => ({ ...current, [detailTab]: '' }))
        setSubmittedQueries((current) => ({ ...current, [detailTab]: '' }))
      }}
    />
  )
  const detailNav = (
    <div className="py-2.5" data-profile-subtabs="content">
      <div className="flex min-h-9 flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {visibleDetailTabs.map(({ value, label, icon: Icon }) => {
            const isActive = detailTab === value
            return (
              <button
                key={value}
                type="button"
                data-active={isActive}
                data-profile-subtab={value}
                onClick={() => switchTab(value)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium leading-4 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal ${isActive ? 'border-signal/35 bg-signal-soft text-signal' : 'border-line bg-surface text-muted hover:text-ink'}`}
              >
                <Icon size={13} />
                <span>{label}</span>
              </button>
            )
          })}
        </div>
        {showGraphTools && (
          <div className="ml-auto flex shrink-0 whitespace-nowrap">{graphCreateAction}</div>
        )}
      </div>
      <div className="mt-2.5 flex flex-wrap items-center gap-2.5">
        <div className="min-w-0 flex-1">{detailSearch}</div>
        {detailTab === 'expressions' && <ExpressionSortFilter value={expressionSort} onChange={setExpressionSort} size="wide" />}
      </div>
    </div>
  )
  const detailPanels = (
    <>
      <div hidden={detailTab !== 'expressions'}>
        {submittedQueries.expressions && <p className="pt-2 text-xs leading-5 text-muted">找到 {visibleExpressions.length} {searchConfigs.expressions.unit}{searchConfigs.expressions.label}</p>}
        <ActionPostList nodes={visibleExpressions} actions={allActions} users={users} mode="expression" searchQuery={submittedQueries.expressions} infinite active={active && tab === 'expressions'} onExplore={onOpenNode} renderContext={context} />
      </div>
      <div hidden={detailTab !== 'problems'}>
        {submittedQueries.problems && <p className="pt-2 text-xs leading-5 text-muted">找到 {visibleProblems.length} {searchConfigs.problems.unit}{searchConfigs.problems.label}</p>}
        {problemsLoading ? (
          <div className="pt-4"><ListSkeleton rows={3} /></div>
        ) : !visibleProblems.length ? (
          submittedQueries.problems
            ? <EmptyState compact title="没有找到匹配的问题" description="换个关键词试试" />
            : <EmptyState title={problemEmptyTitle ?? '还没有发起过问题'} />
        ) : (
          <section className="divide-y divide-line/60">
            {visibleProblems.map((problem) => (
              <ProblemListRow
                key={problem.uuid}
                problem={problem}
                searchQuery={submittedQueries.problems}
                onOpen={() => handleOpenProblem(problem.graphUuid, problem.uuid)}
                onOpenGraph={onOpenGraph}
              />
            ))}
          </section>
        )}
      </div>
      <div hidden={detailTab !== 'actions'}>
        {submittedQueries.actions && <p className="pt-2 text-xs leading-5 text-muted">找到 {visibleFacts.length} {searchConfigs.actions.unit}{searchConfigs.actions.label}</p>}
        <ActionPostList nodes={visibleFacts} actions={allActions} users={users} mode="objective" searchQuery={submittedQueries.actions} infinite active={active && tab === 'actions'} onExplore={onOpenNode} renderContext={context} />
      </div>
      {visibleGraphs && (
        <div hidden={detailTab !== 'graphs'}>
          {submittedQueries.graphs && <p className="pt-3 text-xs leading-5 text-muted">找到 {visibleGraphs.length} {searchConfigs.graphs.unit}{searchConfigs.graphs.label}</p>}
          {graphsLoading ? (
            <div className="pt-4"><ListSkeleton rows={3} /></div>
          ) : graphEmptyTitle && !visibleGraphs.length && !submittedQueries.graphs ? (
            <EmptyState title={graphEmptyTitle} />
          ) : (
            <GraphList items={visibleGraphs.map((graph) => getGraphActivity(graph, allActions))} searchQuery={submittedQueries.graphs} onOpen={onOpenGraph} infinite active={active && tab === 'graphs'} />
          )}
        </div>
      )}
    </>
  )
  if (!home) {
    return (
      <div ref={contentRef} className="flow-root min-h-dvh [overflow-anchor:none]">
        <div ref={navigationRef} className={`sticky top-0 z-20 bg-paper ${compactTabs ? '' : 'mt-[23px]'}`}>
          {detailNav}
        </div>
        {detailPanels}
      </div>
    )
  }
  return (
    <div ref={contentRef} className="[overflow-anchor:none]">
      <TabsRoot value={primaryTab} onValueChange={switchPrimaryTab} className="flow-root min-h-dvh">
        <div ref={navigationRef} className={`sticky top-0 z-20 bg-paper ${compactTabs ? '' : 'mt-[23px]'}`}>
          <div className="flex items-center justify-between gap-4">
            <TabsList showDivider={false} compact>
              <TabsTrigger value="home" compact={compactTabs}><span className="inline-flex items-center gap-1.5"><Home size={16} />主页</span></TabsTrigger>
              <TabsTrigger value="content" compact={compactTabs}><span className="inline-flex items-center gap-1.5"><Layers size={16} />内容</span></TabsTrigger>
            </TabsList>
            {primaryTab === 'content' && contentHeaderTrailing}
          </div>
          {primaryTab === 'content' && detailNav}
        </div>
        <TabsContent value="home" keepMounted>{home(active && tab === 'home')}</TabsContent>
        <TabsContent value="content" keepMounted>{detailPanels}</TabsContent>
      </TabsRoot>
    </div>
  )
}
