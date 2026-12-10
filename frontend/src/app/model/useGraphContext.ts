import { useEffect, useMemo, useRef } from 'react'
import { useQuery } from '@tanstack/react-query'
import { graphKeys, readGraphDetail } from '../../entities/graph/api/graphs'
import { expressionKeys, readGraphExpressions } from '../../entities/expression/api/expressions'
import type { VersionedAction } from '../../entities/action/api/context'
import type { UserProfile } from '../../entities/profile/model/types'

/** 图详情与问题回应共用的单图上下文；读取图详情与本图表达摘要。 */
export function useGraphContext(scope: string, graphUuid: string, enabled: boolean, detailActive = enabled) {
  const graph = useQuery({ queryKey: graphKeys.detail(scope, graphUuid), queryFn: ({ signal }) => readGraphDetail(graphUuid, signal), enabled: enabled && Boolean(graphUuid) })
  const expressions = useQuery({
    queryKey: expressionKeys.graphList(graphUuid, '', 'latest'),
    queryFn: ({ signal }) => readGraphExpressions(graphUuid, { page: 1, pageSize: 50, sort: 'latest', signal }),
    enabled: enabled && Boolean(graphUuid),
  })
  const { refetch: refetchGraph, isFetched: graphFetched } = graph
  const { refetch: refetchExpressions, isFetched: expressionsFetched } = expressions
  const active = useRef(false)
  const activeGraph = useRef('')
  const activeDetail = useRef(false)
  useEffect(() => {
    if (!enabled || !graphUuid) {
      active.current = false
      activeGraph.current = ''
      activeDetail.current = false
      return
    }
    const enteringDetail = detailActive && !activeDetail.current
    const entered = !active.current || activeGraph.current !== graphUuid
    active.current = true
    activeGraph.current = graphUuid
    activeDetail.current = detailActive
    if (!entered && !enteringDetail) return
    if (graphFetched || expressionsFetched) {
      void refetchGraph()
      void refetchExpressions()
    }
  }, [enabled, graphUuid, detailActive, graphFetched, expressionsFetched, refetchGraph, refetchExpressions])

  const actions = useMemo<VersionedAction[]>(() => (expressions.data?.items ?? []).map((expr, idx) => ({
    uuid: expr.uuid,
    graphUuid: expr.graphUuid,
    number: idx + 1,
    authorUuid: expr.authorUuid,
    author: expr.author ? {
      uuid: expr.author.uuid,
      name: expr.author.name,
      email: '',
      gender: 'unknown',
      bio: '',
      avatar: expr.author.avatar,
      activeDays: 0,
    } : undefined,
    markdown: expr.markdown,
    expressionTitle: expr.title,
    expressionMarkdown: expr.markdown,
    citationCount: expr.citationCount,
    problem: expr.problem,
    images: [],
    conversation: [],
    createdAt: expr.createdAt,
    branchOrder: 1,
    version: expr.version,
  })), [expressions.data?.items])

  const graphs = graph.data ? [graph.data] : []
  const users = useMemo(() => {
    const byId = new Map<string, UserProfile>()
    for (const node of actions) if (node.author && !byId.has(node.author.uuid)) byId.set(node.author.uuid, node.author)
    return [...byId.values()]
  }, [actions])
  return { graph: graph.data, graphs, actions, users, error: graph.error ?? expressions.error, loading: enabled && !graph.data }
}
