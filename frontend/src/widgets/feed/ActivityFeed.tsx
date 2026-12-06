import { Footprints, Home, Layers, Link2, MessageCircle, Network } from 'lucide-react'
import { useCallback, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { getGraphActivity } from '../../entities/graph/lib/activity'
import { searchGraphs } from '../../entities/graph/lib/search'
import { GraphContextLink } from '../../entities/graph/ui/GraphContextLink'
import { getPublishedExpressions } from '../../entities/action/lib/published'
import { getActionReferences, type ActionReference } from '../../entities/action/lib/references'
import { matchesCitationPeople } from '../../entities/action/lib/citation-filter'
import { sortActionsNewestFirst } from '../../entities/action/lib/expressions'
import { searchActions, searchExpressions } from '../../entities/action/lib/search'
import type { ActionDocumentMode, ActionNode, CitationStance } from '../../entities/action/model/types'
import { CitationStanceFilter } from '../../entities/action/ui/CitationStanceFilter'
import type { Graph } from '../../entities/graph/model/types'
import type { ProfileCitationDirection } from '../../entities/profile/api/profiles'
import type { UserProfile } from '../../entities/profile/model/types'
import { ListSkeleton } from '../../shared/ui/ListSkeleton'
import { SearchInput } from '../../shared/ui/SearchInput'
import { TabsContent, TabsList, TabsRoot, TabsTrigger } from '../../shared/ui/tabs/Tabs'
import { ActionPostList } from '../action-posts/ui/ActionPostList'
import { GraphList } from '../graphs/GraphList'
import { CitationList } from '../citation-list/ui/CitationList'
import { getRetainedTabScrollTop } from '../../shared/lib/tab-scroll'

export type ActivityTab = 'home' | 'expressions' | 'citations' | 'actions' | 'graphs'

type ActivityPrimaryTab = 'home' | 'content'
type ActivityDetailTab = Exclude<ActivityTab, 'home'>
type SearchableDetailTab = 'expressions' | 'actions' | 'graphs'

const detailTabs: Array<{ value: ActivityDetailTab; label: string; icon: typeof MessageCircle }> = [
  { value: 'expressions', label: '表达', icon: MessageCircle },
  { value: 'citations', label: '引用', icon: Link2 },
  { value: 'actions', label: '行动', icon: Footprints },
  { value: 'graphs', label: '图', icon: Network },
]

const searchConfigs: Record<SearchableDetailTab, { label: string; placeholder: string; unit: string }> = {
  expressions: { label: '表达', placeholder: '搜索表达标题或正文', unit: '条' },
  actions: { label: '行动', placeholder: '搜索行动正文或节点编号', unit: '条' },
  graphs: { label: '图', placeholder: '搜索图名称或简介', unit: '个' },
}

const emptySearchMap: Record<SearchableDetailTab, string> = {
  expressions: '',
  actions: '',
  graphs: '',
}

const citationDirectionOptions: Array<{ value: ProfileCitationDirection; label: string }> = [
  { value: 'outgoing', label: '发起的' },
  { value: 'incoming', label: '收到的' },
]

function isSearchableTab(tab: ActivityDetailTab): tab is SearchableDetailTab {
  return tab === 'expressions' || tab === 'actions' || tab === 'graphs'
}

/** Retains the public profile's two-level tabs, detail subtabs and reading positions. */
export function ActivityFeed({ actions, allActions = actions, users, graphs, authorUuids, graphItems, active = true, compactTabs = false, tabRequest, tab: controlledTab, onTabChange, citationDirection: controlledCitationDirection, onCitationDirectionChange, citationsLoading = false, home, contentHeaderTrailing, graphToolbar, onOpenNode, onOpenReference, onOpenGraph }: {
  actions: ActionNode[]; allActions?: ActionNode[]; users: UserProfile[]; graphs: Graph[]; authorUuids?: string[]
  graphItems?: Graph[]; active?: boolean; compactTabs?: boolean
  tabRequest?: { value: ActivityTab }
  tab?: ActivityTab
  onTabChange?: (tab: ActivityTab) => void
  citationDirection?: ProfileCitationDirection
  onCitationDirectionChange?: (direction: ProfileCitationDirection) => void
  citationsLoading?: boolean
  home?: (active: boolean) => ReactNode
  contentHeaderTrailing?: ReactNode
  graphToolbar?: ReactNode
  onOpenNode: (node: ActionNode, mode: ActionDocumentMode) => void
  onOpenReference?: (reference: ActionReference) => void
  onOpenGraph: (id: string) => void

}) {
  const [internalTab, setInternalTab] = useState<ActivityTab>(home ? 'home' : 'expressions')
  const [lastDetailTab, setLastDetailTab] = useState<ActivityDetailTab>(() => (controlledTab && controlledTab !== 'home' ? controlledTab : 'expressions'))
  const [internalCitationDirection, setInternalCitationDirection] = useState<ProfileCitationDirection>('outgoing')
  const [citationStance, setCitationStance] = useState<CitationStance | ''>('')
  const [citationQuery, setCitationQuery] = useState('')
  const [submittedCitationQuery, setSubmittedCitationQuery] = useState('')
  const [searchDrafts, setSearchDrafts] = useState(emptySearchMap)
  const [submittedQueries, setSubmittedQueries] = useState(emptySearchMap)
  const tab = controlledTab ?? internalTab
  const activeCitationDirection = controlledCitationDirection ?? internalCitationDirection
  const changeCitationDirection = useCallback((next: ProfileCitationDirection) => {
    if (controlledCitationDirection === undefined) setInternalCitationDirection(next)
    onCitationDirectionChange?.(next)
  }, [controlledCitationDirection, onCitationDirectionChange])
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
  const visibleExpressions = useMemo(
    () => submittedQueries.expressions ? searchExpressions(expressions, allActions, submittedQueries.expressions) : expressions,
    [allActions, expressions, submittedQueries.expressions],
  )
  const visibleFacts = useMemo(
    () => submittedQueries.actions ? searchActions(facts, submittedQueries.actions) : facts,
    [facts, submittedQueries.actions],
  )
  const visibleGraphs = useMemo(
    () => graphItems ? (submittedQueries.graphs ? searchGraphs(graphItems, submittedQueries.graphs) : graphItems) : undefined,
    [graphItems, submittedQueries.graphs],
  )
  const context = (node: ActionNode) => <GraphContextLink id={node.graphUuid} title={graphs.find((graph) => graph.uuid === node.graphUuid)?.title} onOpen={onOpenGraph} />
  const citationReferences = useMemo(() => (
    getActionReferences(allActions)
      .filter((reference) => {
        if (!reference.isCitation) return false
        if (authorUuids) {
          const matchesAuthor = activeCitationDirection === 'incoming'
            ? authorUuids.includes(reference.source.authorUuid)
            : authorUuids.includes(reference.target.authorUuid)
          if (!matchesAuthor) return false
        }
        return (!citationStance || reference.stance === citationStance) && matchesCitationPeople(reference, users, submittedCitationQuery)
      })
      .sort((a, b) => (Date.parse(b.target.createdAt) || 0) - (Date.parse(a.target.createdAt) || 0) || b.target.number - a.target.number)
  ), [activeCitationDirection, allActions, authorUuids, citationStance, users, submittedCitationQuery])
  const citationContext = (reference: ReturnType<typeof getActionReferences>[number]) => <GraphContextLink id={reference.target.graphUuid} title={graphs.find((graph) => graph.uuid === reference.target.graphUuid)?.title} onOpen={onOpenGraph} />
  const visibleDetailTabs = detailTabs.filter(({ value }) => value !== 'graphs' || Boolean(graphItems))
  const searchableTab = isSearchableTab(detailTab) ? detailTab : undefined
  const activeSearchConfig = searchableTab ? searchConfigs[searchableTab] : undefined
  const detailNav = (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-2.5" data-profile-subtabs="content">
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
      {detailTab === 'citations' && (
        <div className="flex flex-wrap items-center gap-2" data-profile-citation-filters="true">
          <SearchInput
            label="引用"
            placeholder="搜索引用人或被引用人"
            value={citationQuery}
            size="standard"
            onChange={setCitationQuery}
            onSubmit={() => setSubmittedCitationQuery(citationQuery.trim())}
            onClear={() => { setCitationQuery(''); setSubmittedCitationQuery('') }}
          />
          <div className="flex flex-wrap items-center gap-1.5">
            {citationDirectionOptions.map((option) => {
              const isActive = activeCitationDirection === option.value
              return (
                <button
                  key={option.value}
                  type="button"
                  data-active={isActive}
                  data-citation-direction={option.value}
                  onClick={() => changeCitationDirection(option.value)}
                  className={`rounded-full border px-2.5 py-0.5 text-xs font-medium leading-5 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal ${isActive ? 'border-signal/35 bg-signal-soft text-signal' : 'border-line bg-surface text-muted hover:text-ink'}`}
                >
                  {option.label}
                </button>
              )
            })}
          </div>
          <span className="h-3.5 w-px bg-line" />
          <CitationStanceFilter value={citationStance} onChange={setCitationStance} />
        </div>
      )}
      {searchableTab && activeSearchConfig && (
        <SearchInput
          label={activeSearchConfig.label}
          placeholder={activeSearchConfig.placeholder}
          value={searchDrafts[searchableTab]}
          size="standard"
          onChange={(next) => setSearchDrafts((current) => ({ ...current, [searchableTab]: next }))}
          onSubmit={() => setSubmittedQueries((current) => ({ ...current, [searchableTab]: searchDrafts[searchableTab].trim() }))}
          onClear={() => {
            setSearchDrafts((current) => ({ ...current, [searchableTab]: '' }))
            setSubmittedQueries((current) => ({ ...current, [searchableTab]: '' }))
          }}
        />
      )}
    </div>
  )
  const detailPanels = (
    <>
      <div hidden={detailTab !== 'expressions'}>
        {submittedQueries.expressions && <p className="pt-2 text-xs leading-5 text-muted">找到 {visibleExpressions.length} {searchConfigs.expressions.unit}{searchConfigs.expressions.label}</p>}
        <ActionPostList nodes={visibleExpressions} actions={allActions} users={users} mode="expression" searchQuery={submittedQueries.expressions} infinite active={active && tab === 'expressions'} onExplore={onOpenNode} renderContext={context} />
      </div>
      <div hidden={detailTab !== 'citations'}>
        {submittedCitationQuery && <p className="pt-2 text-xs leading-5 text-muted">找到 {citationReferences.length} 条引用</p>}
        {citationsLoading
          ? <div className="pt-4"><ListSkeleton rows={3} /></div>
          : <CitationList references={citationReferences} users={users} active={active && tab === 'citations'} infinite={false} showEnd searchQuery={submittedCitationQuery} onExplore={(reference) => onOpenReference ? onOpenReference(reference) : onOpenNode(reference.target, 'expression')} onOpenSource={(reference) => onOpenNode(reference.source, 'expression')} renderContext={citationContext} />}
      </div>
      <div hidden={detailTab !== 'actions'}>
        {submittedQueries.actions && <p className="pt-2 text-xs leading-5 text-muted">找到 {visibleFacts.length} {searchConfigs.actions.unit}{searchConfigs.actions.label}</p>}
        <ActionPostList nodes={visibleFacts} actions={allActions} users={users} mode="objective" searchQuery={submittedQueries.actions} infinite active={active && tab === 'actions'} onExplore={onOpenNode} renderContext={context} />
      </div>
      {visibleGraphs && (
        <div hidden={detailTab !== 'graphs'}>
          {graphToolbar}
          {submittedQueries.graphs && <p className="pt-3 text-xs leading-5 text-muted">找到 {visibleGraphs.length} {searchConfigs.graphs.unit}{searchConfigs.graphs.label}</p>}
          <GraphList items={visibleGraphs.map((graph) => getGraphActivity(graph, allActions))} searchQuery={submittedQueries.graphs} onOpen={onOpenGraph} infinite active={active && tab === 'graphs'} />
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
