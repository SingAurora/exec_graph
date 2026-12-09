import { MessageSquare } from 'lucide-react'
import { GraphContextLink } from '../../graph/ui/GraphContextLink'
import type { UserProfile } from '../../profile/model/types'
import { ProfilePreview } from '../../profile/ui/ProfilePreview'
import { formatFullPublicationTime, formatPublicationTime } from '../../../shared/lib/date'
import { getMarkdownSummary } from '../../../shared/lib/markdownSummary'
import { getSearchExcerpt } from '../../../shared/lib/search'
import { Avatar } from '../../../shared/ui/Avatar'
import { HighlightedText } from '../../../shared/ui/HighlightedText'
import type { ProblemView } from '../model/types'

type ProblemListRowProps = {
  problem: ProblemView
  authorProfile?: UserProfile
  searchQuery?: string
  onOpen: () => void
  onOpenGraph?: (graphUuid: string) => void
}

/** 两处问题列表共用的条目，提供问题、发起人和所属图的独立入口。 */
export function ProblemListRow({ problem, authorProfile, searchQuery, onOpen, onOpenGraph }: ProblemListRowProps) {
  const background = getMarkdownSummary(problem.descriptionMarkdown)
  const excerpt = searchQuery ? getSearchExcerpt(background, searchQuery) : background
  const author = authorProfile ?? problem.author
  const authorName = author?.name ?? problem.authorUuid
  const hasAnswers = problem.answerCount > 0
  const activityTime = hasAnswers ? problem.lastActivityAt : problem.createdAt
  const authorClassName = 'relative z-10 inline-flex min-w-0 max-w-full items-center gap-1.5 rounded-sm hover:text-signal focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal'
  const authorContent = (
    <>
      <Avatar profile={author} label={authorName.slice(0, 1)} size="small" />
      <span className="truncate">{authorName}</span>
    </>
  )

  return (
    <article className="relative isolate min-w-0 py-5" data-problem-id={problem.uuid}>
      <h3 className="text-base font-semibold leading-[1.6] tracking-[-.02em] text-ink">
        <button
          className="max-w-full cursor-pointer rounded-sm border-0 bg-transparent p-0 text-left wrap-break-word transition-colors hover:text-signal after:absolute after:inset-x-0 after:inset-y-1 after:rounded-lg focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-signal"
          type="button"
          onClick={onOpen}
        >
          <HighlightedText text={problem.title} query={searchQuery} />
        </button>
      </h3>

      {excerpt && (
        <p className="mt-2 line-clamp-2 text-sm leading-[1.8] wrap-break-word text-copy">
          <HighlightedText text={excerpt} query={searchQuery} />
        </p>
      )}

      <footer className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs leading-5 text-muted">
        {onOpenGraph && (
          <div className="relative z-10 inline-flex min-w-0 max-w-full items-center">
            <GraphContextLink id={problem.graphUuid} title={problem.graphTitle} onOpen={onOpenGraph} />
          </div>
        )}
        {authorProfile ? (
          <ProfilePreview profile={authorProfile} userUuid={problem.authorUuid} className={authorClassName}>
            {authorContent}
          </ProfilePreview>
        ) : (
          <a
            href={`#profile?userUuid=${encodeURIComponent(problem.authorUuid)}`}
            className={authorClassName}
            title={`查看 ${authorName} 的个人资料`}
          >
            {authorContent}
          </a>
        )}
        <time className="relative z-10 cursor-text" dateTime={activityTime} title={formatFullPublicationTime(activityTime)}>
          {hasAnswers ? '最近演进' : '发起于'} {formatPublicationTime(activityTime)}
        </time>
        <span className="ml-auto inline-flex items-center gap-1 whitespace-nowrap tabular-nums">
          <MessageSquare size={12} />
          {hasAnswers ? `${problem.answerCount} 条有效回答` : '待首答'}
        </span>
      </footer>
    </article>
  )
}
