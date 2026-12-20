import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { getActionParentUuids } from '../../../entities/expression/lib/graph'
import { parseExpressionSearchInput } from '../../../entities/expression/lib/tag-search'
import type { ActionDocumentMode } from '../../../entities/expression/model/node-types'
import type { ExpressionSort } from '../../../entities/expression/ui/ExpressionSortFilter'
import {
  expressionKeys,
  readGraphCitationNetwork,
  readGraphExpressions,
  readUserExpressionTags,
} from '../../../entities/expression/api/expressions'
import type { Graph } from '../../../entities/graph/model/types'
import { problemKeys, readProblem, readProblemAnswers } from '../../../entities/problem/api/problems'
import type { ProblemFeedSort } from '../../../entities/problem/model/types'
import type { UserProfile } from '../../../entities/profile/model/types'
import { replaceHashSilently, setCurrentRouteTitle } from '../../../shared/lib/navigation'
import { firstLevelPageCache } from '../../../shared/lib/query-cache'
import { observeListEnd } from '../../../shared/lib/useInfiniteList'
import type { ProblemGraphHighlight } from '../../action-graph/lib/problemHighlight'
import { adaptCitationNetworkForGraph } from '../lib/citation-network-adapter'
import {
  popGraphDetailHistory,
  pushGraphDetailHistory,
  type GraphDetailHistoryEntry,
  type GraphDetailTarget,
} from '../lib/detail-history'
import { createGraphTabSearchState } from '../lib/tab-search'

export type GraphTab = 'expressions' | 'problems' | 'settings'

export type GraphExternalFocus = { requestId: string } & (
  | { nodeUuid: string; mode: ActionDocumentMode }
  | { problemUuid: string; submitNodeUuid?: string; throughUpdateUuid?: string }
)

type UseGraphDetailStateOptions = {
  graph: Graph
  active: boolean
  isAuthenticated: boolean
  externalFocus?: GraphExternalFocus
  users: UserProfile[]
}

/** 图详情页的数据查询、左图高亮计算、右侧 Tab 滚动记忆与原地详情/深链接同步。 */
export function useGraphDetailState({ graph, active, isAuthenticated, externalFocus, users }: UseGraphDetailStateOptions) {
  const handledExternalFocus = useRef<string | undefined>(undefined)
  const exprEndRef = useRef<HTMLParagraphElement>(null)
  const rightScrollRef = useRef<HTMLDivElement>(null)
  const tabScroll = useRef<Partial<Record<GraphTab, number>>>({})

  const [activeTab, setActiveTab] = useState<GraphTab>(
    externalFocus && 'problemUuid' in externalFocus ? 'problems' : 'expressions',
  )
  const [readingExprUuid, setReadingExprUuid] = useState<string | null>(
    externalFocus && 'nodeUuid' in externalFocus ? externalFocus.nodeUuid : null,
  )
  const [readingProblemUuid, setReadingProblemUuid] = useState<string | null>(
    externalFocus && 'problemUuid' in externalFocus ? externalFocus.problemUuid : null,
  )
  const [problemMeta, setProblemMeta] = useState<{ submitNodeUuid?: string; throughUpdateUuid?: string } | null>(
    externalFocus && 'problemUuid' in externalFocus
      ? { submitNodeUuid: externalFocus.submitNodeUuid, throughUpdateUuid: externalFocus.throughUpdateUuid }
      : null,
  )
  const [detailHistory, setDetailHistory] = useState<GraphDetailHistoryEntry[]>([])
  const [graphExpanded, setGraphExpanded] = useState(false)
  const [focusRequest, setFocusRequest] = useState(0)
  const [tabSearch, setTabSearch] = useState(createGraphTabSearchState)
  const [activeExprTag, setActiveExprTag] = useState('')
  const [submittedExprFilter, setSubmittedExprFilter] = useState({ keyword: '', exactTag: '', tagPrefix: '' })
  const [expressionSort, setExpressionSort] = useState<ExpressionSort>('citations')
  const [problemSort, setProblemSort] = useState<ProblemFeedSort>('answers')
  const [hoveredListExprUuid, setHoveredListExprUuid] = useState<string | null>(null)
  const [hoveredProblemNodeUuid, setHoveredProblemNodeUuid] = useState<string | null>(null)

  const parsedExprSearch = useMemo(
    () => parseExpressionSearchInput(tabSearch.drafts.expressions, activeExprTag),
    [tabSearch.drafts.expressions, activeExprTag],
  )

  const graphUserTagsQuery = useQuery({
    queryKey: expressionKeys.userTags(graph.uuid),
    queryFn: ({ signal }) => readUserExpressionTags(graph.uuid, signal),
    enabled: active && isAuthenticated && activeTab === 'expressions' && Boolean(graph.uuid),
    ...firstLevelPageCache,
  })

  const expressionsQuery = useInfiniteQuery({
    queryKey: expressionKeys.graphList(
      graph.uuid,
      submittedExprFilter.keyword,
      expressionSort,
      submittedExprFilter.exactTag,
      submittedExprFilter.tagPrefix,
    ),
    queryFn: ({ pageParam, signal }) => readGraphExpressions(graph.uuid, {
      keyword: submittedExprFilter.keyword || undefined,
      tag: submittedExprFilter.exactTag || undefined,
      tagPrefix: submittedExprFilter.tagPrefix || undefined,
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

  const readingProblemOnly = Boolean(readingProblemUuid && !readingExprUuid)
  const activeProblemQuery = useQuery({
    queryKey: problemKeys.detail(readingProblemUuid ?? ''),
    queryFn: ({ signal }) => readProblem(readingProblemUuid ?? '', signal),
    enabled: active && readingProblemOnly,
  })
  const activeProblemAnswersQuery = useQuery({
    queryKey: problemKeys.answers(readingProblemUuid ?? '', 1),
    queryFn: ({ signal }) => readProblemAnswers(readingProblemUuid ?? '', 1, 30, signal),
    enabled: active && readingProblemOnly,
  })

  const {
    hasNextPage: hasMoreExpressions,
    isFetchingNextPage: fetchingMoreExpressions,
    fetchNextPage: fetchMoreExpressions,
  } = expressionsQuery

  useEffect(() => observeListEnd(
    exprEndRef.current,
    active && !readingExprUuid && activeTab === 'expressions' && Boolean(hasMoreExpressions) && !fetchingMoreExpressions,
    () => { void fetchMoreExpressions() },
  ), [active, readingExprUuid, activeTab, hasMoreExpressions, fetchingMoreExpressions, fetchMoreExpressions])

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

  const highlightedPath = useMemo(() => {
    if (!readingExprUuid) return []
    const tip = networkGraph.actions.find((node) => node.uuid === readingExprUuid)
    if (!tip) return []
    const directSourceIds = new Set(getActionParentUuids(tip))
    const directSources = networkGraph.actions.filter((node) => directSourceIds.has(node.uuid))
    return [...directSources, tip]
  }, [networkGraph.actions, readingExprUuid])

  const problemHighlight = useMemo<ProblemGraphHighlight | null>(() => {
    if (!readingProblemOnly || !readingProblemUuid) return null
    const problem = activeProblemQuery.data
    if (!problem || problem.uuid !== readingProblemUuid) return null
    const answerNodeUuids = (activeProblemAnswersQuery.data?.items ?? []).map((item) => item.nodeUuid)
    return {
      problemUuid: problem.uuid,
      title: problem.title,
      focusNodeUuid: answerNodeUuids[0],
      answerNodeUuids,
    }
  }, [readingProblemOnly, readingProblemUuid, activeProblemQuery.data, activeProblemAnswersQuery.data?.items])

  const expressionTotal = expressionsQuery.data?.pages[0]?.total ?? graph.expressionCount ?? expressionItems.length
  const participantUuids = useMemo(() => {
    const ids = new Set<string>(graph.participantUuids ?? [])
    for (const item of expressionItems) ids.add(item.authorUuid)
    for (const item of networkQuery.data?.expressions ?? []) ids.add(item.authorUuid)
    for (const item of networkGraph.actions) ids.add(item.authorUuid)
    return [...ids]
  }, [graph.participantUuids, expressionItems, networkQuery.data?.expressions, networkGraph.actions])

  const switchTab = (nextTab: GraphTab) => {
    if (nextTab === activeTab) return
    if (rightScrollRef.current) tabScroll.current[activeTab] = rightScrollRef.current.scrollTop
    setActiveTab(nextTab)
  }

  useLayoutEffect(() => {
    if (!active || readingExprUuid || readingProblemUuid) return
    const frame = requestAnimationFrame(() => {
      if (rightScrollRef.current) rightScrollRef.current.scrollTop = tabScroll.current[activeTab] ?? 0
    })
    return () => cancelAnimationFrame(frame)
  }, [active, activeTab, readingExprUuid, readingProblemUuid])

  useLayoutEffect(() => {
    if (!active || !externalFocus || externalFocus.requestId === handledExternalFocus.current) return
    handledExternalFocus.current = externalFocus.requestId
    setDetailHistory([])
    if ('nodeUuid' in externalFocus) {
      setReadingProblemUuid(null)
      setProblemMeta(null)
      setReadingExprUuid(externalFocus.nodeUuid)
      setGraphExpanded(false)
      setFocusRequest((value) => value + 1)
    } else if ('problemUuid' in externalFocus) {
      setActiveTab('problems')
      setReadingExprUuid(null)
      setReadingProblemUuid(externalFocus.problemUuid)
      setHoveredProblemNodeUuid(null)
      setProblemMeta({
        submitNodeUuid: externalFocus.submitNodeUuid,
        throughUpdateUuid: externalFocus.throughUpdateUuid,
      })
      setGraphExpanded(false)
      setFocusRequest((value) => value + 1)
    }
  }, [active, externalFocus])

  useEffect(() => {
    if (!active || typeof window === 'undefined') return
    const currentView = window.location.hash.slice(1).split('?')[0]
    if (currentView !== 'graph') return
    const params = new URLSearchParams({ graphUuid: graph.uuid })
    if (readingExprUuid) {
      params.set('nodeUuid', readingExprUuid)
      params.set('document', 'expression')
    } else if (readingProblemUuid) {
      params.set('problemUuid', readingProblemUuid)
    }
    const nextHash = 'graph?' + params.toString()
    if (window.location.hash.slice(1) !== nextHash) replaceHashSilently(nextHash)
    if (!readingExprUuid && !readingProblemUuid) setCurrentRouteTitle(graph.title)
  }, [active, graph.uuid, graph.title, readingExprUuid, readingProblemUuid])

  const currentDetailTarget = (): GraphDetailTarget | null => {
    if (readingExprUuid) return { kind: 'expression', uuid: readingExprUuid }
    if (readingProblemUuid) return { kind: 'problem', uuid: readingProblemUuid }
    return null
  }

  const openExpressionDetail = (expressionUuid: string) => {
    const current = currentDetailTarget()
    const scrollTop = rightScrollRef.current?.scrollTop ?? 0
    if (!current && rightScrollRef.current) {
      tabScroll.current[activeTab] = scrollTop
    }
    setDetailHistory((stack) => pushGraphDetailHistory(stack, current, { kind: 'expression', uuid: expressionUuid }, scrollTop))
    setReadingProblemUuid(null)
    setHoveredProblemNodeUuid(null)
    setProblemMeta(null)
    setReadingExprUuid(expressionUuid)
    setGraphExpanded(false)
    setFocusRequest((value) => value + 1)
    requestAnimationFrame(() => {
      if (rightScrollRef.current) rightScrollRef.current.scrollTop = 0
    })
  }

  const openProblemDetail = (problemUuid: string) => {
    const current = currentDetailTarget()
    const scrollTop = rightScrollRef.current?.scrollTop ?? 0
    if (!current && rightScrollRef.current) {
      tabScroll.current[activeTab] = scrollTop
    }
    setDetailHistory((stack) => pushGraphDetailHistory(stack, current, { kind: 'problem', uuid: problemUuid }, scrollTop))
    setActiveTab('problems')
    setReadingExprUuid(null)
    setReadingProblemUuid(problemUuid)
    setHoveredProblemNodeUuid(null)
    setProblemMeta(null)
    setGraphExpanded(false)
    setFocusRequest((value) => value + 1)
    requestAnimationFrame(() => {
      if (rightScrollRef.current) rightScrollRef.current.scrollTop = 0
    })
  }

  const goBackInDetail = () => {
    const { entry, rest } = popGraphDetailHistory(detailHistory)
    if (!entry) {
      closeDetailToList()
      return
    }
    setDetailHistory(rest)
    setHoveredProblemNodeUuid(null)
    setProblemMeta(null)
    setGraphExpanded(false)
    if (entry.kind === 'problem') {
      setActiveTab('problems')
      setReadingExprUuid(null)
      setReadingProblemUuid(entry.uuid)
    } else {
      setReadingProblemUuid(null)
      setReadingExprUuid(entry.uuid)
    }
    setFocusRequest((value) => value + 1)
    requestAnimationFrame(() => {
      if (rightScrollRef.current) rightScrollRef.current.scrollTop = entry.scrollTop
    })
  }

  const submitExprSearch = () => {
    const next = parseExpressionSearchInput(tabSearch.drafts.expressions, activeExprTag)
    setSubmittedExprFilter({
      keyword: next.keyword,
      exactTag: isAuthenticated ? next.exactTag : '',
      tagPrefix: isAuthenticated ? next.tagPrefix : '',
    })
  }

  const selectExprTag = (tag: string, remainingKeyword?: string) => {
    if (!isAuthenticated) return
    const nextKeyword = (remainingKeyword ?? (parsedExprSearch.mode === 'tag-typing' ? parsedExprSearch.keyword : tabSearch.drafts.expressions)).trim()
    setActiveExprTag(tag)
    setTabSearch((curr) => ({ ...curr, drafts: { ...curr.drafts, expressions: nextKeyword } }))
    setSubmittedExprFilter({ keyword: nextKeyword, exactTag: tag, tagPrefix: '' })
  }

  const clearExprTag = () => {
    setActiveExprTag('')
    const nextKeyword = tabSearch.drafts.expressions.trim()
    setSubmittedExprFilter({ keyword: nextKeyword, exactTag: '', tagPrefix: '' })
  }

  const clearExprSearch = () => {
    setActiveExprTag('')
    setTabSearch((curr) => ({
      drafts: { ...curr.drafts, expressions: '' },
      submitted: { ...curr.submitted, expressions: '' },
    }))
    setSubmittedExprFilter({ keyword: '', exactTag: '', tagPrefix: '' })
  }

  const closeDetailToList = () => {
    setDetailHistory([])
    setReadingExprUuid(null)
    setReadingProblemUuid(null)
    setHoveredProblemNodeUuid(null)
    setProblemMeta(null)
  }

  return {
    exprEndRef,
    rightScrollRef,
    activeTab,
    switchTab,
    readingExprUuid,
    readingProblemUuid,
    readingProblemOnly,
    detailHistory,
    goBackInDetail,
    problemMeta,
    setProblemMeta,
    graphExpanded,
    setGraphExpanded,
    focusRequest,
    tabSearch,
    setTabSearch,
    activeExprTag,
    parsedExprSearch,
    submittedExprFilter,
    graphUserTags: graphUserTagsQuery.data?.items ?? [],
    submitExprSearch,
    selectExprTag,
    clearExprTag,
    clearExprSearch,
    expressionSort,
    setExpressionSort,
    problemSort,
    setProblemSort,
    hoveredListExprUuid,
    setHoveredListExprUuid,
    hoveredProblemNodeUuid,
    setHoveredProblemNodeUuid,
    expressionsQuery,
    networkQuery,
    expressionItems,
    expressionTotal,
    hasMoreExpressions: Boolean(hasMoreExpressions),
    networkGraph,
    highlightedPath,
    problemHighlight,
    participantUuids,
    openExpressionDetail,
    openProblemDetail,
    closeDetailToList,
  }
}
