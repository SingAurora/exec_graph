import { useEffect, useRef } from 'react'
import type { ProblemView } from '../../../entities/problem/model/types'
import { ProblemListRow } from '../../../entities/problem/ui/ProblemListRow'
import type { UserProfile } from '../../../entities/profile/model/types'
import { observeListEnd } from '../../../shared/lib/useInfiniteList'
import { EmptyState, ListEmptyState } from '../../../shared/ui/empty-state/EmptyState'
import { ListEnd } from '../../../shared/ui/ListEnd'

type Props = {
  problems: ProblemView[]
  users?: UserProfile[]
  searchQuery?: string
  active: boolean
  hasMore?: boolean
  loadingMore?: boolean
  onLoadMore?: () => void
  onOpenProblem: (graphUuid: string, problemUuid: string) => void
  onOpenGraph: (graphUuid: string) => void
}

/** 发现页的跨图问题列表，支持搜索高亮和进入所属行动图。 */
export function DiscoveryProblemList({
  problems,
  users = [],
  searchQuery,
  active,
  hasMore = false,
  loadingMore = false,
  onLoadMore,
  onOpenProblem,
  onOpenGraph,
}: Props) {
  const endRef = useRef<HTMLParagraphElement>(null)

  useEffect(() => observeListEnd(endRef.current, active && hasMore && !loadingMore && Boolean(onLoadMore), () => {
    onLoadMore?.()
  }), [active, hasMore, loadingMore, onLoadMore])

  if (!problems.length) {
    return searchQuery?.trim()
      ? (
        <EmptyState compact title="没有找到匹配的问题" description="换个关键词试试" />
      )
      : (
        <ListEmptyState />
      )
  }

  return (
    <div className="min-w-0">
      <section className="divide-y divide-line/60">
        {problems.map((problem) => (
          <ProblemListRow
            key={problem.uuid}
            problem={problem}
            authorProfile={users.find((user) => user.uuid === problem.authorUuid)}
            searchQuery={searchQuery}
            onOpen={() => onOpenProblem(problem.graphUuid, problem.uuid)}
            onOpenGraph={onOpenGraph}
          />
        ))}
      </section>
      <ListEnd ref={endRef} hasMore={hasMore && !loadingMore} className="py-7" />
    </div>
  )
}
