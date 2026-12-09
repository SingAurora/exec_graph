import { useEffect, useRef } from 'react'
import { MessageSquare, Trophy } from 'lucide-react'
import { GraphContextLink } from '../../../entities/graph/ui/GraphContextLink'
import { PROBLEM_CITATION_RULE_LABELS, type ProblemView } from '../../../entities/problem/model/types'
import type { UserProfile } from '../../../entities/profile/model/types'
import { ProfilePreview } from '../../../entities/profile/ui/ProfilePreview'
import { formatFullPublicationTime, formatPublicationTime } from '../../../shared/lib/date'
import { getMarkdownSummary } from '../../../shared/lib/markdownSummary'
import { getSearchExcerpt } from '../../../shared/lib/search'
import { observeListEnd } from '../../../shared/lib/useInfiniteList'
import { Avatar } from '../../../shared/ui/Avatar'
import { EmptyState, ListEmptyState } from '../../../shared/ui/empty-state/EmptyState'
import { HighlightedText } from '../../../shared/ui/HighlightedText'
import { ListEnd } from '../../../shared/ui/ListEnd'
import { Tooltip } from '../../../shared/ui/tooltip/Tooltip'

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

/** 发现页跨图问题列表：展示命题标题、当前最佳回答预览、所属行动图与演进活跃信息。 */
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
        {problems.map((problem) => {
          const best = problem.bestAnswer
          const bestPreview = best
            ? (best.expressionTitle?.trim() || getMarkdownSummary(best.expressionSnapshot) || `节点 ${best.nodeCode}`)
            : ''
          const introRaw = getMarkdownSummary(problem.descriptionMarkdown || problem.ruleText)
          const introExcerpt = introRaw && searchQuery ? getSearchExcerpt(introRaw, searchQuery) : introRaw
          const authorProfile = users.find((user) => user.uuid === problem.authorUuid)
          const authorName = authorProfile?.name ?? problem.author?.name ?? problem.authorUuid
          const activityLabel = problem.answerCount > 0 ? '最近演进' : '发起于'
          const activityTime = problem.answerCount > 0 ? problem.lastActivityAt : problem.createdAt

          return (
            <article key={problem.uuid} className="group relative isolate min-w-0 py-5" data-problem-id={problem.uuid}>
              <button
                className="absolute inset-x-0 inset-y-1 z-0 w-full cursor-pointer rounded-lg border-0 bg-transparent p-0 text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-signal"
                type="button"
                title={`查看问题：${problem.title}`}
                onClick={() => onOpenProblem(problem.graphUuid, problem.uuid)}
              />
              <div className="pointer-events-none relative">
                <div className="flex flex-wrap items-start justify-between gap-2.5">
                  <h3 className="min-w-0 flex-1 text-base font-semibold leading-[1.6] tracking-[-.02em] text-ink transition-colors group-hover:text-signal">
                    <span className="mr-1 font-medium text-signal opacity-75">#</span>
                    <HighlightedText text={problem.title} query={searchQuery} />
                  </h3>
                  <span className="shrink-0 rounded-full bg-soft px-2.5 py-0.5 text-xs font-medium text-copy">
                    {PROBLEM_CITATION_RULE_LABELS[problem.citationRule]}
                  </span>
                </div>

                {best ? (
                  <div className="mt-2.5 rounded-lg bg-soft/60 px-3 py-2">
                    <div className="flex flex-wrap items-center gap-2 text-xs leading-5">
                      <span className="inline-flex items-center gap-1 font-medium text-signal">
                        <Trophy size={12} />
                        第 {problem.bestGeneration} 代最佳
                      </span>
                      <span className="inline-flex items-center gap-1.5 text-ink">
                        <Avatar
                          profile={best.author}
                          label={(best.author?.name ?? best.authorUuid).slice(0, 1)}
                          size="small"
                        />
                        <span>{best.author?.name ?? best.authorUuid}</span>
                      </span>
                      <span className="text-muted">节点 {best.nodeCode}</span>
                    </div>
                    <p className="mt-1 line-clamp-2 text-xs leading-5 text-copy">{bestPreview}</p>
                  </div>
                ) : (
                  <div className="mt-2">
                    {introExcerpt && (
                      <p className="line-clamp-2 text-sm leading-[1.8] text-copy">
                        <HighlightedText text={introExcerpt} query={searchQuery} />
                      </p>
                    )}
                    <p className="mt-1.5 text-xs leading-5 text-muted">暂无回答 · 成为第 1 代最佳</p>
                  </div>
                )}

                <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs leading-5 text-muted">
                  <div className="pointer-events-auto relative z-10 inline-flex min-w-0 max-w-full items-center leading-5">
                    <GraphContextLink id={problem.graphUuid} title={problem.graphTitle} onOpen={onOpenGraph} />
                  </div>
                  {authorProfile ? (
                    <ProfilePreview
                      profile={authorProfile}
                      userUuid={problem.authorUuid}
                      className="pointer-events-auto relative z-10 inline-flex min-w-0 max-w-full items-center gap-1.5 rounded-sm text-xs leading-5 text-muted hover:text-signal focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal"
                    >
                      <Avatar profile={authorProfile} label={authorName.slice(0, 1)} size="small" />
                      <span className="truncate">{authorName}</span>
                    </ProfilePreview>
                  ) : (
                    <a
                      href={`#profile?userUuid=${encodeURIComponent(problem.authorUuid)}`}
                      className="pointer-events-auto relative z-10 inline-flex min-w-0 max-w-full items-center gap-1.5 rounded-sm text-xs leading-5 text-muted hover:text-signal focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal"
                      title={`查看 ${authorName} 的个人资料`}
                    >
                      <Avatar profile={problem.author} label={authorName.slice(0, 1)} size="small" />
                      <span className="truncate">{authorName}</span>
                    </a>
                  )}
                  <time
                    className="pointer-events-auto relative z-10 cursor-text"
                    dateTime={activityTime}
                    title={formatFullPublicationTime(activityTime)}
                  >
                    {activityLabel} {formatPublicationTime(activityTime)}
                  </time>
                  <span className="pointer-events-auto relative z-10 ml-auto inline-flex items-center leading-5">
                    <Tooltip content={`${problem.answerCount} 条有效回答`}>
                      <span
                        className="inline-flex items-center gap-1 whitespace-nowrap tabular-nums"
                        data-tooltip={`${problem.answerCount} 条有效回答`}
                      >
                        <MessageSquare size={12} />
                        {problem.answerCount}
                      </span>
                    </Tooltip>
                  </span>
                </div>
              </div>
            </article>
          )
        })}
      </section>
      <ListEnd ref={endRef} hasMore={hasMore && !loadingMore} className="py-7" />
    </div>
  )
}
