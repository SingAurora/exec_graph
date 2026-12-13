import { Lightbulb, UsersRound, Waypoints } from 'lucide-react'
import type { ReactNode } from 'react'
import { GraphContextLink } from '../../graph/ui/GraphContextLink'
import { getMarkdownSummary } from '../../../shared/lib/markdownSummary'
import { getSearchExcerpt } from '../../../shared/lib/search'
import { HighlightedText } from '../../../shared/ui/HighlightedText'
import { Tooltip } from '../../../shared/ui/tooltip/Tooltip'
import { normalizeProblemKind, type ProblemView } from '../model/types'
import { ProblemKindBadge } from './ProblemKindBadge'

type ProblemListRowProps = {
  problem: ProblemView
  searchQuery?: string
  updates?: ReactNode
  onOpen: () => void
  onOpenGraph?: (graphUuid: string) => void
}

/** 问题列表共用的条目，展示规则、最佳回答和有效回答数。 */
export function ProblemListRow({ problem, searchQuery, updates, onOpen, onOpenGraph }: ProblemListRowProps) {
  const rule = getMarkdownSummary(problem.ruleText)
  const ruleExcerpt = searchQuery ? getSearchExcerpt(rule, searchQuery) : rule
  const best = problem.bestAnswer
  const isDiscuss = normalizeProblemKind(problem.kind) === 'discuss'
  const answerCountLabel = `${problem.answerCount} 条有效回答`
  const followerCount = problem.followerCount ?? 0
  const followerCountLabel = `${followerCount} 人关注`

  return (
    <article className="relative isolate min-w-0 py-5" data-problem-id={problem.uuid}>
      <div className="flex min-w-0 items-baseline gap-2">
        <h3 className="min-w-0 flex-1 text-base font-semibold leading-[1.6] tracking-[-.02em] text-ink">
          <button
            className="max-w-full cursor-pointer rounded-sm border-0 bg-transparent p-0 text-left wrap-break-word transition-colors hover:text-signal after:absolute after:inset-x-0 after:inset-y-1 after:rounded-lg focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-signal"
            type="button"
            onClick={onOpen}
          >
            <HighlightedText text={problem.title} query={searchQuery} />
          </button>
        </h3>
        <ProblemKindBadge kind={problem.kind} className="relative z-10 self-center" />
      </div>

      {updates && <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium text-signal">{updates}</div>}

      {ruleExcerpt && (
        <p className="mt-2 line-clamp-2 text-sm leading-6 wrap-break-word text-copy">
          <span className="mr-2 text-xs font-medium text-muted">规则</span>
          <HighlightedText text={ruleExcerpt} query={searchQuery} />
        </p>
      )}

      {best && (
        <div className="mt-1.5 flex min-w-0 items-baseline gap-2 text-sm leading-6">
          <span className={`shrink-0 text-xs font-medium ${isDiscuss ? 'text-adopt' : 'text-signal'}`}>
            {isDiscuss ? '最新' : '最佳'}
          </span>
          <span className="max-w-[35%] truncate text-muted">{best.author?.name ?? best.authorUuid}</span>
          <span className="min-w-0 truncate text-copy">{best.expressionTitle.trim() || '未命名观点'}</span>
        </div>
      )}

      <footer className="mt-2.5 flex min-w-0 items-center gap-3 text-xs leading-5 text-muted">
        {onOpenGraph ? (
          <div className="relative z-10 inline-flex min-w-0 items-center">
            <GraphContextLink id={problem.graphUuid} title={problem.graphTitle} onOpen={onOpenGraph} />
          </div>
        ) : (
          <span className="inline-flex min-w-0 items-center gap-1.5">
            <Waypoints size={12} className="shrink-0" />
            <span className="truncate">{problem.graphTitle ?? '引文图'}</span>
          </span>
        )}
        <span className="relative z-10 ml-auto inline-flex shrink-0 items-center gap-3 leading-5">
          <Tooltip content={followerCountLabel}>
            <span className="inline-flex items-center gap-1 whitespace-nowrap tabular-nums" data-tooltip={followerCountLabel}>
              <UsersRound size={12} />{followerCount}
            </span>
          </Tooltip>
          <Tooltip content={answerCountLabel}>
            <span className="inline-flex items-center gap-1 whitespace-nowrap tabular-nums" data-tooltip={answerCountLabel}>
              <Lightbulb size={12} />{problem.answerCount}
            </span>
          </Tooltip>
        </span>
      </footer>
    </article>
  )
}
