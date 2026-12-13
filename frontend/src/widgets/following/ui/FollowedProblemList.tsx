import { Target } from 'lucide-react'
import { useInfiniteQuery } from '@tanstack/react-query'
import { useEffect, useRef } from 'react'
import { followingTabKeys, readFollowingProblems } from '../../../entities/following/api/following'
import { GraphContextLink } from '../../../entities/graph/ui/GraphContextLink'
import { ProblemKindBadge } from '../../../entities/problem/ui/ProblemKindBadge'
import { FollowButton } from '../../../features/follow/ui/FollowButton'
import { getMarkdownSummary } from '../../../shared/lib/markdownSummary'
import { firstLevelPageCache } from '../../../shared/lib/query-cache'
import { observeListEnd } from '../../../shared/lib/useInfiniteList'
import { EmptyState } from '../../../shared/ui/empty-state/EmptyState'
import { ListEnd } from '../../../shared/ui/ListEnd'
import { ListSkeleton } from '../../../shared/ui/ListSkeleton'

type Props = {
  scope: string
  active: boolean
  followingProblemUuids?: string[]
  onOpenGraph: (graphUuid: string) => void
  onOpenProblem: (graphUuid: string, problemUuid: string, throughUpdateUuid?: string) => void
  onSetProblemFollow?: (id: string, following: boolean) => boolean | Promise<boolean>
}

/** 展示当前账号关注的问题，与关注用户／图列表保持一致的简洁结构。 */
export function FollowedProblemList({ scope, active, followingProblemUuids = [], onOpenGraph, onOpenProblem, onSetProblemFollow }: Props) {
  const endRef = useRef<HTMLParagraphElement>(null)
  const { data, isLoading, isError, error, hasNextPage, isFetching, fetchNextPage, refetch } = useInfiniteQuery({
    queryKey: followingTabKeys.problems(scope),
    queryFn: ({ pageParam, signal }) => readFollowingProblems(pageParam, signal),
    initialPageParam: 1,
    getNextPageParam: (page) => page.hasMore ? page.page + 1 : undefined,
    enabled: active,
    ...firstLevelPageCache,
  })
  useEffect(() => observeListEnd(endRef.current, active && hasNextPage && !isFetching && !isError, () => {
    void fetchNextPage()
  }), [active, hasNextPage, isFetching, isError, fetchNextPage])

  if (isLoading) {
    return (
      <ListSkeleton rows={4} />
    )
  }
  if (isError) {
    return (
      <div className="empty-state">
        <p>{error.message}</p>
        <button type="button" className="quiet-button" onClick={() => { void refetch() }}>重试</button>
      </div>
    )
  }
  const items = [...new Map(data?.pages.flatMap((page) => page.items).map((problem) => [problem.uuid, problem])).values()]
  if (!items.length) {
    return (
      <EmptyState compact title="还没有关注的问题" description="在问题详情点击「关注问题」，就能在这里看到后续进展。" />
    )
  }
  return (
    <section>
      <ul className="divide-y divide-line/60">
        {items.map((problem) => {
          const rule = getMarkdownSummary(problem.ruleText)
          return (
            <li key={problem.uuid} className="flex items-center gap-4 py-4" data-problem-id={problem.uuid}>
              <div className="grid min-w-0 flex-1 gap-1">
                <div className="flex min-w-0 items-center gap-2">
                  <button
                    type="button"
                    className="inline-flex min-w-0 flex-1 cursor-pointer items-center gap-1.5 rounded-sm border-0 bg-transparent p-0 text-left text-base font-semibold leading-6 text-ink transition-colors hover:text-signal focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal"
                    onClick={() => onOpenProblem(problem.graphUuid, problem.uuid, problem.latestUpdateUuid)}
                  >
                    <Target size={15} className="shrink-0 text-muted" />
                    <span className="min-w-0 truncate">{problem.title}</span>
                  </button>
                  <ProblemKindBadge kind={problem.kind} />
                </div>
                <p className="truncate text-sm leading-6 text-copy">{rule || '暂无规则'}</p>
                <div className="pt-0.5">
                  <GraphContextLink id={problem.graphUuid} title={problem.graphTitle} onOpen={onOpenGraph} />
                </div>
              </div>
              {onSetProblemFollow && (
                <FollowButton
                  kind="problem"
                  name={problem.title}
                  following={followingProblemUuids.includes(problem.uuid)}
                  onChange={(next) => onSetProblemFollow(problem.uuid, next)}
                />
              )}
            </li>
          )
        })}
      </ul>
      <ListEnd ref={endRef} hasMore={hasNextPage && !isFetching} className="py-7" />
    </section>
  )
}
