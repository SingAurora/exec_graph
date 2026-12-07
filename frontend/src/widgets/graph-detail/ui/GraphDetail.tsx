import {Footprints, Link2, MessageCircle, Plus, Settings2, Sparkles} from 'lucide-react'
import {type CSSProperties, type ReactNode, useCallback, useLayoutEffect, useMemo, useRef, useState} from 'react'
import type {ActionDocumentMode, ActionNode, BranchMode, CitationStance} from '../../../entities/action/model/types'
import {getActionParentUuids, getAncestors} from '../../../entities/action/lib/graph'
import {getActionExpressionNodes, sortActionsNewestFirst} from '../../../entities/action/lib/expressions'
import {getPublishedExpressions} from '../../../entities/action/lib/published'
import {getActionReferences, type ActionReference} from '../../../entities/action/lib/references'
import {filterCitations} from '../../../entities/action/lib/citation-filter'
import {searchActions, searchExpressions} from '../../../entities/action/lib/search'
import {CitationStanceFilter} from '../../../entities/action/ui/CitationStanceFilter'
import {ExpressionSortFilter, type ExpressionSort} from '../../../entities/action/ui/ExpressionSortFilter'
import {ActionGraph} from '../../action-graph/ui/ActionGraph'
import {ActionDetail} from '../../action-detail/ui/ActionDetail'
import {useNodeDocuments} from '../../../features/action-generation/model/useNodeDocuments'
import {ActionReadingPane} from '../../action-detail/ui/ActionReadingPane'
import {ActionReferenceDetail} from '../../action-reference/ui/ActionReferenceDetail'
import type {Graph} from '../../../entities/graph/model/types'
import type {UserProfile} from '../../../entities/profile/model/types'
import {TabsContent, TabsList, TabsRoot, TabsTrigger} from '../../../shared/ui/tabs/Tabs'
import {GraphSettingsPanel} from '../../../features/graph/ui/GraphSettingsPanel'
import {DeleteGraph} from '../../../features/graph/ui/DeleteGraph'
import {getGraphDeletionDisabledReason, isGraphParticipant} from '../../../entities/graph/lib/permissions'
import {ActionPostList} from '../../action-posts/ui/ActionPostList'
import {CitationList} from '../../citation-list/ui/CitationList'
import {GraphHeader} from '../../../entities/graph/ui/GraphHeader'
import {GraphDetailsAside} from '../../graph-details/ui/GraphDetailsAside'
import {FollowButton} from '../../../features/follow/ui/FollowButton'
import {ListEmptyState} from '../../../shared/ui/empty-state/EmptyState'
import {SearchInput} from '../../../shared/ui/SearchInput'
import {getRetainedTabScrollTop} from '../../../shared/lib/tab-scroll'
import {useAppearanceStore} from '../../../features/appearance/model/appearance-store'
import {
    clearGraphTabSearch,
    createGraphTabSearchState,
    submitGraphTabSearch,
    updateGraphTabDraft,
} from '../lib/tab-search'

/** 图详情接收业务数据及应用层回调；界面不直接发请求或导入演示数据。 */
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
    onEditExpression: (node: ActionNode) => void
    onPublishNodeDocument: (nodeUuid: string, expectedVersion: number, kind: 'expression') => Promise<void>
    onDeleteNode: (node: ActionNode) => Promise<void>
    onDeleteGraph: (graphUuid: string, expectedNodeCount: number) => boolean | Promise<boolean>
    following: boolean
    onSetGraphFollow: (graphUuid: string, following: boolean) => boolean | Promise<boolean>
}

type GraphSelection = { kind: 'node' | 'reference'; id: string }
type GraphTab = 'expressions' | 'citations' | 'facts' | 'explore' | 'settings'

/** 图详情各列表 Tab 共用的两栏布局：左侧内容随页面自然滚动，右侧图信息随视口吸顶。 */
const listLayoutClass = 'grid grid-cols-[minmax(0,1fr)_220px] items-start gap-7 max-[800px]:grid-cols-1'

type GraphSidebarProps = {
    graph: Graph
    actionCount: number
    lastActionAt?: string
    participantUuids: string[]
    users: UserProfile[]
}

/** 列表和搜索页共用的图信息栏，避免三处重复传同一组 props。 */
function GraphSidebar({graph, actionCount, lastActionAt, participantUuids, users}: GraphSidebarProps) {
    return (
        <GraphDetailsAside
            description={graph.description}
            descriptionMarkdown={graph.descriptionMarkdown ?? false}
            createdAt={graph.createdAt}
            actionCount={actionCount}
            lastActionAt={lastActionAt}
            participantUuids={participantUuids}
            users={users}
        />
    )
}

type GraphListPanelProps = GraphSidebarProps & { children: ReactNode }

/** 列表 Tab 的统一容器；左侧内容全页自然滚动，右侧图信息保持吸顶。 */
function GraphListPanel({children, ...sidebar}: GraphListPanelProps) {
    return (
        <div className="mt-2">
            <div className={listLayoutClass}>
                <div className="min-w-0">
                    {children}
                </div>
                <div className="sticky top-[var(--graph-sticky-top)] max-[800px]:static">
                    <GraphSidebar {...sidebar} />
                </div>
            </div>
        </div>
    )
}

/** 图详情协调中心：装配表达、行动和探索，管理选择、定位及各栏目阅读状态。 */
export function GraphDetail({
                                graph,
                                active = true,
                                externalFocus,
                                currentUserUuid,
                                users,
                                actions,
                                onCreateAction,
                                onContinueAction,
                                onOpenActionArchive,
                                onUpdateGraph,
                                onEditExpression,
                                onPublishNodeDocument,
                                onDeleteNode,
                                onDeleteGraph,
                                following,
                                onSetGraphFollow,
                            }: GraphDetailProps) {
    const showActionGraphLegend = useAppearanceStore((state) => state.showActionGraphLegend)
    const graphBackground = useAppearanceStore((state) => state.graphBackground)
    const handledExternalFocus = useRef<string | undefined>(undefined)
    const workspaceRef = useRef<HTMLDivElement>(null)
    const navAnchorRef = useRef<HTMLDivElement>(null)
    const headerRef = useRef<HTMLDivElement>(null)
    const [headerHeight, setHeaderHeight] = useState(44)
    const tabScroll = useRef<Partial<Record<GraphTab, number>>>({})
    const pendingScroll = useRef<number | undefined>(undefined)
    const pendingLocate = useRef(false)
    const lastTab = useRef<GraphTab>('expressions')
    const wasActive = useRef(active)
    const leavingPage = useRef(false)
    const [activeTab, setActiveTab] = useState<GraphTab>('expressions')
    const [visitedExplore, setVisitedExplore] = useState(false)
    const [focusRequest, setFocusRequest] = useState(0)
    const [nodeLocateRequest, setNodeLocateRequest] = useState(0)
    const [detailsVisible, setDetailsVisible] = useState(true)
    const [documentMode, setDocumentMode] = useState<ActionDocumentMode>('objective')
    const [tabSearch, setTabSearch] = useState(createGraphTabSearchState)
    const [expressionSort, setExpressionSort] = useState<ExpressionSort>('recent')
    const [citationStance, setCitationStance] = useState<CitationStance | ''>('')
    // ── 页面数据：三类列表语义不同，不能互相合并 ──
    // 表达展示所有节点的有效看法，行动展示全部记录，引用箭头展示态度和快照。
    const endpoints = useMemo(() => getActionExpressionNodes(actions), [actions])
    const expressionNodes = useMemo(() => getPublishedExpressions(actions), [actions])
    const facts = useMemo(() => sortActionsNewestFirst(actions), [actions])
    const [highlightTipId, setHighlightTipId] = useState<string>()
    const defaultNode = endpoints[0] ?? facts[0]
    const highlightedPath = useMemo(() => highlightTipId ? getAncestors(actions, highlightTipId) : [], [actions, highlightTipId])
    const references = useMemo(() => getActionReferences(actions), [actions])
    const citationCountsByNode = useMemo(() => {
        const counts = new Map<string, number>()
        for (const reference of references) {
            if (reference.isCitation) counts.set(reference.source.uuid, (counts.get(reference.source.uuid) ?? 0) + 1)
        }
        return counts
    }, [references])
    const visibleExpressions = useMemo(() => {
        const filtered = searchExpressions(expressionNodes, actions, tabSearch.submitted.expressions)
        if (expressionSort !== 'citations') return filtered
        return [...filtered].sort((a, b) => {
            const ca = a.citationCount ?? citationCountsByNode.get(a.uuid) ?? 0
            const cb = b.citationCount ?? citationCountsByNode.get(b.uuid) ?? 0
            return cb - ca || Date.parse(b.createdAt) - Date.parse(a.createdAt)
        })
    }, [expressionNodes, actions, tabSearch.submitted.expressions, expressionSort, citationCountsByNode])
    const visibleCitations = useMemo(() => filterCitations(references, users, { stance: citationStance, query: tabSearch.submitted.citations }), [references, citationStance, users, tabSearch.submitted.citations])
    const visibleFacts = useMemo(() => searchActions(facts, tabSearch.submitted.facts), [facts, tabSearch.submitted.facts])
    const participantUuids = [...new Set(actions.map((action) => action.authorUuid))]
    const contributorIds = useMemo(() => {
        const counts = new Map<string, number>()
        for (const action of actions) counts.set(action.authorUuid, (counts.get(action.authorUuid) ?? 0) + 1)
        return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([id]) => id)
    }, [actions])
    // 图主或贡献最多的用户可以编辑图；普通参与者只能进入设置查看删除状态。
    const canEditGraph = graph.ownerUuid === currentUserUuid || contributorIds.includes(currentUserUuid)
    const isParticipant = isGraphParticipant(graph, currentUserUuid, actions)
    const deletionDisabledReason = getGraphDeletionDisabledReason(graph, currentUserUuid, actions)
    const canAccessSettings = canEditGraph || isParticipant
    // ── 选中与阅读：selection 是当前查看对象，highlightTip 是画布高亮主链 ──
    // 当前选择可以是节点或箭头；它和高亮路线终点分离，浏览其他节点不会改变高亮主链。
    const [selection, setSelection] = useState<GraphSelection>()
    const selectedReference = selection?.kind === 'reference' ? references.find((reference) => reference.uuid === selection.id) : undefined
    const selected = selectedReference ? undefined : actions.find((node) => selection?.kind === 'node' && node.uuid === selection.id) ?? defaultNode
    const nodeDocuments = useNodeDocuments({
        node: selected,
        enabled: Boolean(selected && selected.authorUuid === currentUserUuid && selected.nodeReady === false),
        onPublished: onPublishNodeDocument,
    })
    const selectNode = (id: string) => {
        if (selected?.uuid !== id) setDocumentMode('objective')
        setSelection({kind: 'node', id})
        setDetailsVisible(true)
    }
    const hideDetails = () => {
        workspaceRef.current?.focus({preventScroll: true})
        setDetailsVisible(false)
    }

    // ── Tab 与阅读位置：普通列表和设置随窗口自然滚动，进入探索自动回顶并铺满视口 ──
    const rememberTabScroll = useCallback((tab: GraphTab = activeTab) => {
        if (tab !== 'explore') tabScroll.current[tab] = window.scrollY
    }, [activeTab])
    const switchTab = (tab: GraphTab) => {
        if (tab === activeTab) return
        const currentTop = window.scrollY
        if (activeTab !== 'explore') tabScroll.current[activeTab] = currentTop
        if (tab === 'explore') {
            setVisitedExplore(true)
            pendingScroll.current = 0
            pendingLocate.current = true
        } else if (activeTab === 'explore') {
            pendingScroll.current = tabScroll.current[tab] ?? 0
        } else {
            const navTop = navAnchorRef.current ? navAnchorRef.current.getBoundingClientRect().top + currentTop : currentTop
            pendingScroll.current = getRetainedTabScrollTop(tabScroll.current[tab], currentTop, navTop)
        }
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
        const locate = pendingLocate.current && activeTab === 'explore'
        pendingLocate.current = false
        const targetTop = activeTab === 'explore' ? 0 : (pendingScroll.current ?? (returning ? tabScroll.current[activeTab] : undefined))
        pendingScroll.current = undefined
        // 等新面板完成布局后再恢复阅读位置；离开时取消动画帧，避免隐藏页面的回调抢走滚动位置。
        const frame = window.requestAnimationFrame(() => {
            if (targetTop !== undefined) window.scrollTo({top: targetTop, behavior: 'instant'})
            if (locate) workspaceRef.current?.focus({preventScroll: true})
        })
        return () => window.cancelAnimationFrame(frame)
    }, [activeTab, active, rememberTabScroll])

    // ── 事件处理：从列表进入探索、创建、编辑、归档都先记住当前阅读位置 ──
    const openInExplore = (node: ActionNode, mode: ActionDocumentMode) => {
        setDetailsVisible(true)
        setHighlightTipId(node.uuid)
        setSelection({kind: 'node', id: node.uuid})
        setDocumentMode(mode)
        setFocusRequest((value) => value + 1)
        pendingLocate.current = true
        switchTab('explore')
    }
    const openCitationInExplore = (reference: ActionReference) => {
        setDetailsVisible(true)
        setSelection({kind: 'reference', id: reference.uuid})
        setFocusRequest((value) => value + 1)
        pendingLocate.current = true
        switchTab('explore')
    }
    // 引用条目定位具体箭头，两端表达、引用态度、观点和快照在右侧一起展示。

    const rememberPagePosition = () => {
        rememberTabScroll()
        leavingPage.current = true
    }
    useLayoutEffect(() => {
        // 消费 URL 深链接传来的单次定位请求；普通重新渲染不能反复打断用户当前阅读。
        if (!active || !externalFocus || externalFocus.requestId === handledExternalFocus.current) return
        const reference = 'referenceUuid' in externalFocus ? references.find((item) => item.uuid === externalFocus.referenceUuid) : undefined
        const node = 'nodeUuid' in externalFocus ? actions.find((item) => item.uuid === externalFocus.nodeUuid) : undefined
        if (!reference && !node) return
        handledExternalFocus.current = externalFocus.requestId
        setDetailsVisible(true)
        setHighlightTipId(reference ? undefined : node?.uuid)
        if (reference) setSelection({kind: 'reference', id: reference.uuid})
        else if (node) setSelection({kind: 'node', id: node.uuid})
        if ('mode' in externalFocus) setDocumentMode(externalFocus.mode)
        setVisitedExplore(true)
        setFocusRequest((value) => value + 1)
        pendingLocate.current = true
        pendingScroll.current = 0
        setActiveTab('explore')
        const frame = window.requestAnimationFrame(() => {
            window.scrollTo({top: 0, behavior: 'instant'})
            workspaceRef.current?.focus({preventScroll: true})
        })
        return () => window.cancelAnimationFrame(frame)
    }, [active, externalFocus, actions, references])
    const createAction = () => {
        rememberPagePosition()
        onCreateAction(graph.uuid)
    }
    const continueAction = (node: ActionNode) => {
        rememberPagePosition()
        onContinueAction(node, 'continue')
    }
    const openArchive = (node: ActionNode) => {
        rememberPagePosition()
        onOpenActionArchive(node)
    }
    const editExpression = (node: ActionNode) => {
        rememberPagePosition()
        setDocumentMode('expression')
        onEditExpression(node)
    }

    // ── 探索阅读面板：节点、引用和空状态三种内容互斥 ──
    const readingPane = (
        selectedReference
            ? <ActionReferenceDetail reference={selectedReference} actions={actions} users={users} onHide={hideDetails}
                                     onSelectNode={selectNode}/>
            : selected
                ? (
                    <ActionDetail
                        node={selected}
                        actions={actions}
                        users={users}
                        author={users.find((user) => user.uuid === selected.authorUuid)}
                        isHighlightTip={highlightTipId === selected.uuid}
                        onHighlight={() => setHighlightTipId(selected.uuid)}
                        onHide={hideDetails}
                        onLocate={() => setNodeLocateRequest((value) => value + 1)}
                        recordMode={documentMode}
                        onModeChange={setDocumentMode}
                        onOpenArchive={() => openArchive(selected)}
                        onContinue={() => continueAction(selected)}
                        onSelect={selectNode}
                        onEditExpression={editExpression}
                        terminal={!actions.some((node) => getActionParentUuids(node).includes(selected.uuid))}
                        canDelete={selected.authorUuid === currentUserUuid && !actions.some((node) => getActionParentUuids(node).includes(selected.uuid))}
                        onDelete={() => {
                            void onDeleteNode(selected)
                        }}
                        documents={nodeDocuments.documents}
                        documentsLoading={nodeDocuments.loading}
                        documentsError={nodeDocuments.error}
                        onRegenerateDocuments={() => {
                            void nodeDocuments.retry()
                        }}
                        regenerating={nodeDocuments.working === 'generate'}
                        isAuthor={selected.authorUuid === currentUserUuid}
                    />
                )
                : <p className="p-6 text-sm text-muted">暂无行动</p>
    )


    // 头部高度包含搜索栏；右侧图信息吸顶偏移由实际高度决定。
    useLayoutEffect(() => {
        const element = headerRef.current
        if (!element) return
        const update = () => setHeaderHeight(element.getBoundingClientRect().height)
        update()
        const observer = new ResizeObserver(update)
        observer.observe(element)
        window.addEventListener('resize', update)
        return () => { observer.disconnect(); window.removeEventListener('resize', update) }
    }, [activeTab])

    const isExplore = activeTab === 'explore'

    // ── 渲染：顶部图信息、Tab 列表和各 Tab 内容 ──
    return (
        <section
            className={isExplore
                ? 'flex h-[calc(100dvh-30px)] min-h-[460px] max-w-[1000px] flex-col pb-4 max-[700px]:h-auto max-[700px]:min-h-0 max-[700px]:pt-7'
                : 'max-w-[1000px] pt-0 pb-20 max-[700px]:pt-7'}
            style={{'--graph-sticky-top': `${headerHeight + 4}px`} as CSSProperties}
            onClickCapture={(event) => {
                const link = event.target instanceof Element ? event.target.closest('a') : null
                if (link?.getAttribute('href')?.startsWith('#profile?')) {
                    rememberPagePosition()
                }
            }}
        >
            <GraphHeader graph={graph} compact={isExplore} participantCount={participantUuids.length} expressionCount={expressionNodes.length}
                         actions={<div className="flex items-center gap-2">
                             <FollowButton kind="graph" name={graph.title} following={following}
                                           onChange={(next) => onSetGraphFollow(graph.uuid, next)}/>
                             <button className="header-action font-semibold" type="button" onClick={createAction}><Plus size={16}/>创建新节点
                             </button>
                         </div>}/>
            <TabsRoot value={activeTab} onValueChange={(value) => switchTab(value as GraphTab)} className={isExplore ? 'flex min-h-0 flex-1 flex-col' : undefined}>
                {!isExplore && <div ref={navAnchorRef} className="mt-[23px]" />}
                <div ref={headerRef} className={isExplore ? 'sticky top-0 z-20 shrink-0 bg-paper pt-2' : 'sticky top-0 z-20 bg-paper pb-3'}>
                    <TabsList flush showDivider={false}>
                        <TabsTrigger value="expressions"><span className="inline-flex items-center gap-1.5"><MessageCircle
                            size={16}/>表达</span></TabsTrigger>
                        <TabsTrigger value="citations"><span className="inline-flex items-center gap-1.5"><Link2
                            size={16}/>引用</span></TabsTrigger>
                        <TabsTrigger value="facts"><span className="inline-flex items-center gap-1.5"><Footprints
                            size={16}/>行动</span></TabsTrigger>
                        {canAccessSettings && <TabsTrigger value="settings"><span className="inline-flex items-center gap-1.5"><Settings2
                            size={16}/>设置</span></TabsTrigger>}
                        <TabsTrigger value="explore" className="ml-auto"><span className="inline-flex items-center gap-1.5"><Sparkles
                            size={16}/>探索</span></TabsTrigger>
                    </TabsList>
                    {(activeTab === 'expressions' || activeTab === 'citations' || activeTab === 'facts') && (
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
                                        <ExpressionSortFilter value={expressionSort} onChange={setExpressionSort} />
                                    </>
                                )}
                                {activeTab === 'citations' && (
                                    <>
                                        <div className="min-w-0 flex-1">
                                            <SearchInput
                                                label="引用"
                                                placeholder="搜索引用人或被引用人"
                                                value={tabSearch.drafts.citations}
                                                onChange={(value) => setTabSearch((current) => updateGraphTabDraft(current, 'citations', value))}
                                                onSubmit={() => setTabSearch((current) => submitGraphTabSearch(current, 'citations'))}
                                                onClear={() => setTabSearch((current) => clearGraphTabSearch(current, 'citations'))}
                                                size="wide"
                                            />
                                        </div>
                                        <CitationStanceFilter value={citationStance} onChange={setCitationStance} size="wide" />
                                    </>
                                )}
                                {activeTab === 'facts' && (
                                    <div className="min-w-0 flex-1">
                                        <SearchInput
                                            label="行动"
                                            placeholder="搜索行动正文或节点编号"
                                            value={tabSearch.drafts.facts}
                                            onChange={(value) => setTabSearch((current) => updateGraphTabDraft(current, 'facts', value))}
                                            onSubmit={() => setTabSearch((current) => submitGraphTabSearch(current, 'facts'))}
                                            onClear={() => setTabSearch((current) => clearGraphTabSearch(current, 'facts'))}
                                            size="wide"
                                        />
                                    </div>
                                )}
                            </div>
                        </div>
                    )}
                </div>
                <TabsContent value="expressions" keepMounted>
                    <GraphListPanel graph={graph} actionCount={actions.length} lastActionAt={facts[0]?.createdAt}
                                    participantUuids={participantUuids} users={users}>
                        {tabSearch.submitted.expressions && <p className="pb-2 text-xs leading-5 text-muted">找到 {visibleExpressions.length} 条表达</p>}
                        <ActionPostList nodes={visibleExpressions} actions={actions} users={users} mode="expression" infinite searchQuery={tabSearch.submitted.expressions}
                                        active={active && activeTab === 'expressions'} onExplore={openInExplore}/>
                    </GraphListPanel>
                </TabsContent>
                <TabsContent value="citations" keepMounted>
                    <GraphListPanel graph={graph} actionCount={actions.length} lastActionAt={facts[0]?.createdAt}
                                    participantUuids={participantUuids} users={users}>
                        {tabSearch.submitted.citations && <p className="pb-2 text-xs leading-5 text-muted">找到 {visibleCitations.length} 条引用</p>}
                        <CitationList references={visibleCitations} users={users} active={active && activeTab === 'citations'}
                                      infinite searchQuery={tabSearch.submitted.citations} filtered={Boolean(tabSearch.submitted.citations || citationStance)} onExplore={openCitationInExplore}
                                      onOpenSource={(reference) => openInExplore(reference.source, 'expression')}/>
                    </GraphListPanel>
                </TabsContent>
                <TabsContent value="facts" keepMounted>
                    <GraphListPanel graph={graph} actionCount={actions.length} lastActionAt={facts[0]?.createdAt}
                                    participantUuids={participantUuids} users={users}>
                        {tabSearch.submitted.facts && <p className="pb-2 text-xs leading-5 text-muted">找到 {visibleFacts.length} 条行动</p>}
                        <ActionPostList nodes={visibleFacts} actions={actions} users={users} mode="objective" infinite searchQuery={tabSearch.submitted.facts}
                                        active={active && activeTab === 'facts'} onExplore={openInExplore}/>
                    </GraphListPanel>
                </TabsContent>
                <TabsContent value="explore" keepMounted={visitedExplore} className="mt-3 flex min-h-0 flex-1 flex-col">
                    {!actions.length ? <ListEmptyState/> : (
                        <div ref={workspaceRef}
                             className={`grid min-h-0 flex-1 overflow-hidden rounded-lg border border-line bg-surface outline-none max-[700px]:h-[72dvh] max-[700px]:flex-none ${detailsVisible ? 'grid-cols-[342px_minmax(0,1fr)]' : 'grid-cols-1'}`}
                             tabIndex={-1}>
                            <ActionGraph actions={actions} highlightedPath={highlightedPath} users={users} selectedId={selected?.uuid}
                                         selectedReferenceUuid={selectedReference?.uuid} showLegend={showActionGraphLegend}
                                         background={graphBackground} active={active && activeTab === 'explore'} focusRequest={focusRequest}
                                         locateRequest={nodeLocateRequest} detailsVisible={detailsVisible}
                                         onClearHighlight={() => setHighlightTipId(undefined)} onSelect={selectNode}
                                         onSelectReference={(id) => {
                                             setSelection({kind: 'reference', id});
                                             setDetailsVisible(true)
                                         }}
                                         />
                            <ActionReadingPane
                                readingKey={selectedReference ? `reference:${selectedReference.uuid}` : `node:${selected?.uuid}:${documentMode}`}
                                focusRequest={focusRequest} hidden={!detailsVisible}
                                active={active && activeTab === 'explore' && detailsVisible}>
                                {readingPane}
                            </ActionReadingPane>
                        </div>
                    )}
                </TabsContent>
                {canAccessSettings &&
                    <TabsContent value="settings" keepMounted>
                        <GraphSettingsPanel id="graph-settings" graph={graph} canEdit={canEditGraph}
                                            onSave={(patch) => onUpdateGraph(graph.uuid, patch)}
                                            deletionAction={isParticipant &&
                                                <DeleteGraph title={graph.title} nodeCount={actions.length}
                                                             disabledReason={deletionDisabledReason}
                                                             onDelete={(count) => onDeleteGraph(graph.uuid, count)} />} />
                    </TabsContent>}
            </TabsRoot>
        </section>
    )
}
