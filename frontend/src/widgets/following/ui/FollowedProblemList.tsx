import { useInfiniteQuery } from '@tanstack/react-query'
import { useEffect, useRef } from 'react'
import { followingTabKeys, readFollowingProblems } from '../../../entities/following/api/following'
import { ProblemListRow } from '../../../entities/problem/ui/ProblemListRow'
import { firstLevelPageCache } from '../../../shared/lib/query-cache'
import { observeListEnd } from '../../../shared/lib/useInfiniteList'
import { EmptyState } from '../../../shared/ui/empty-state/EmptyState'
import { ListEnd } from '../../../shared/ui/ListEnd'
import { ListSkeleton } from '../../../shared/ui/ListSkeleton'

type Props = {
  scope: string
  active: boolean
  onOpenGraph: (graphUuid: string) => void
  onOpenProblem: (graphUuid: string, problemUuid: string, throughUpdateUuid?: string) => void
}

/** 展示当前账号关注的话题，滚动到底时读取下一页。 */
export function FollowedProblemList({ scope, active, onOpenGraph, onOpenProblem }: Props) {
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
      <EmptyState compact title="还没有关注的话题" description="在问题详情点击「关注话题」，就能在这里看到后续进展。" />
    )
  }
  return (
    <>
      <section className="divide-y divide-line/60">
        {items.map((problem) => (
          <ProblemListRow
            key={problem.uuid}
            problem={problem}
            onOpen={() => onOpenProblem(problem.graphUuid, problem.uuid, problem.latestUpdateUuid)}
            onOpenGraph={onOpenGraph}
            updates={problem.latestUpdateUuid && (
              <>
                {problem.unreadAnswerCount > 0 && <span>{problem.unreadAnswerCount} 条新回答</span>}
                {problem.bestUpdated && <span>最佳已更新</span>}
                {problem.ruleUpdated && <span>规则已更新</span>}
              </>
            )}
          />
        ))}
      </section>
      <ListEnd ref={endRef} hasMore={hasNextPage && !isFetching} className="py-7" />
    </>
  )
}
