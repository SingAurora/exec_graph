import { Footprints, Home, Layers, Link2, MessageCircle, Network, Search } from 'lucide-react'
import { useCallback, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { getGraphActivity } from '../../entities/graph/lib/activity'
import { GraphContextLink } from '../../entities/graph/ui/GraphContextLink'
import { getPublishedExpressions } from '../../entities/action/lib/published'
import { getActionReferences, type ActionReference } from '../../entities/action/lib/references'
import { sortActionsNewestFirst } from '../../entities/action/lib/expressions'
import type { ActionDocumentMode, ActionNode } from '../../entities/action/model/types'
import type { Graph } from '../../entities/graph/model/types'
import type { UserProfile } from '../../entities/profile/model/types'
import { TabsContent, TabsList, TabsRoot, TabsTrigger } from '../../shared/ui/tabs/Tabs'
import { ActionPostList } from '../action-posts/ui/ActionPostList'
import { GraphList } from '../graphs/GraphList'
import { CitationList } from '../citation-list/ui/CitationList'
import { ProfileSearch } from '../profile-search/ui/ProfileSearch'
import { getRetainedTabScrollTop } from '../../shared/lib/tab-scroll'

export type ActivityTab = 'home' | 'expressions' | 'citations' | 'actions' | 'graphs' | 'search'

type ActivityPrimaryTab = 'home' | 'content'
type ActivityDetailTab = Exclude<ActivityTab, 'home'>

const detailTabs: Array<{ value: ActivityDetailTab; label: string; icon: typeof MessageCircle }> = [
  { value: 'expressions', label: '表达', icon: MessageCircle },
  { value: 'citations', label: '引用', icon: Link2 },
  { value: 'actions', label: '行动', icon: Footprints },
  { value: 'graphs', label: '图', icon: Network },
  { value: 'search', label: '搜索', icon: Search },
]

/** Retains the public profile's two-level tabs, detail subtabs and reading positions. */
export function ActivityFeed({ actions, allActions = actions, users, graphs, authorUuids, graphItems, active = true, compactTabs = false, tabRequest, tab: controlledTab, onTabChange, home, contentHeaderTrailing, graphToolbar, onOpenNode, onOpenReference, onOpenGraph }: {
  actions: ActionNode[]; allActions?: ActionNode[]; users: UserProfile[]; graphs: Graph[]; authorUuids?: string[]
  graphItems?: Graph[]; active?: boolean; compactTabs?: boolean
  tabRequest?: { value: ActivityTab }
  tab?: ActivityTab
  onTabChange?: (tab: ActivityTab) => void
  home?: (active: boolean) => ReactNode
  contentHeaderTrailing?: ReactNode
  graphToolbar?: ReactNode
  onOpenNode: (node: ActionNode, mode: ActionDocumentMode) => void
  onOpenReference?: (reference: ActionReference) => void
  onOpenGraph: (id: string) => void

}) {
  const [internalTab, setInternalTab] = useState<ActivityTab>(home ? 'home' : 'expressions')
  const [lastDetailTab, setLastDetailTab] = useState<ActivityDetailTab>(() => (controlledTab && controlledTab !== 'home' ? controlledTab : 'expressions'))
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
  const include = (node: ActionNode) => !authorUuids || authorUuids.includes(node.authorUuid)
  const expressions = getPublishedExpressions(allActions, authorUuids).filter((node) => actions.some((action) => action.uuid === node.uuid))
  const facts = sortActionsNewestFirst(actions.filter(include))
  const context = (node: ActionNode) => <GraphContextLink id={node.graphUuid} title={graphs.find((graph) => graph.uuid === node.graphUuid)?.title} onOpen={onOpenGraph} />
  const citationReferences = getActionReferences(allActions).filter((reference) => reference.isCitation && (!authorUuids || authorUuids.includes(reference.target.authorUuid)))
  const citationContext = (reference: ReturnType<typeof getActionReferences>[number]) => <GraphContextLink id={reference.target.graphUuid} title={graphs.find((graph) => graph.uuid === reference.target.graphUuid)?.title} onOpen={onOpenGraph} />
  const visibleDetailTabs = detailTabs.filter(({ value }) => value !== 'graphs' || Boolean(graphItems))
  const detailNav = (
    <div className="flex flex-wrap items-center gap-1.5 py-2.5" data-profile-subtabs="content">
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
  )
  const detailPanels = (
    <>
      <div hidden={detailTab !== 'expressions'}>
        <ActionPostList nodes={expressions} actions={allActions} users={users} mode="expression" infinite active={active && tab === 'expressions'} onExplore={onOpenNode} renderContext={context} />
      </div>
      <div hidden={detailTab !== 'citations'}>
        <CitationList references={citationReferences} users={users} active={active && tab === 'citations'} infinite={false} showEnd onExplore={(reference) => onOpenReference ? onOpenReference(reference) : onOpenNode(reference.target, 'expression')} onOpenSource={(reference) => onOpenNode(reference.source, 'expression')} renderContext={citationContext} />
      </div>
      <div hidden={detailTab !== 'actions'}>
        <ActionPostList nodes={facts} actions={allActions} users={users} mode="objective" infinite active={active && tab === 'actions'} onExplore={onOpenNode} renderContext={context} />
      </div>
      {graphItems && (
        <div hidden={detailTab !== 'graphs'}>
          {graphToolbar}
          <GraphList items={graphItems.map((graph) => getGraphActivity(graph, allActions))} onOpen={onOpenGraph} infinite active={active && tab === 'graphs'} />
        </div>
      )}
      <div hidden={detailTab !== 'search'}>
        <ProfileSearch active={active && tab === 'search'} expressions={expressions} actions={facts} allActions={allActions} graphs={graphItems} users={users} profileUuid={authorUuids?.length === 1 ? authorUuids[0] : undefined} onOpenNode={onOpenNode} onOpenGraph={onOpenGraph} renderContext={context} />
      </div>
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
          <div className="flex items-center justify-between gap-4 border-b border-line">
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
