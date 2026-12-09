import { MessageCircle, Network } from 'lucide-react'
import { GraphContextLink } from '../../graph/ui/GraphContextLink'
import { getMarkdownSummary } from '../../../shared/lib/markdownSummary'
import { getSearchExcerpt } from '../../../shared/lib/search'
import { HighlightedText } from '../../../shared/ui/HighlightedText'
import { Tooltip } from '../../../shared/ui/tooltip/Tooltip'
import type { ProblemView } from '../model/types'

type ProblemListRowProps = {
  problem: ProblemView
  searchQuery?: string
  onOpen: () => void
  onOpenGraph?: (graphUuid: string) => void
}

/** 两处问题列表共用的条目，展示规则、最佳回答和有效回答数。 */
export function ProblemListRow({ problem, searchQuery, onOpen, onOpenGraph }: ProblemListRowProps) {
  const background = getMarkdownSummary(problem.descriptionMarkdown)
  const excerpt = searchQuery ? getSearchExcerpt(background, searchQuery) : background
  const rule = getMarkdownSummary(problem.ruleText)
  const ruleExcerpt = searchQuery ? getSearchExcerpt(rule, searchQuery) : rule
  const best = problem.bestAnswer
  const answerCountLabel = `${problem.answerCount} 条有效回答`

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

      {ruleExcerpt && (
        <p className="mt-2 line-clamp-2 text-sm leading-6 wrap-break-word text-copy">
          <span className="mr-2 text-xs font-medium text-muted">规则</span>
          <HighlightedText text={ruleExcerpt} query={searchQuery} />
        </p>
      )}

      {best && (
        <div className="mt-1.5 flex min-w-0 items-baseline gap-2 text-sm leading-6">
          <span className="shrink-0 text-xs font-medium text-signal">最佳</span>
          <span className="max-w-[35%] truncate text-muted">{best.author?.name ?? best.authorUuid}</span>
          <span className="min-w-0 truncate text-copy">{best.expressionTitle.trim() || '未命名表达'}</span>
        </div>
      )}

      <footer className="mt-2.5 flex min-w-0 items-center gap-3 text-xs leading-5 text-muted">
        {onOpenGraph ? (
          <div className="relative z-10 inline-flex min-w-0 items-center">
            <GraphContextLink id={problem.graphUuid} title={problem.graphTitle} onOpen={onOpenGraph} />
          </div>
        ) : (
          <span className="inline-flex min-w-0 items-center gap-1.5">
            <Network size={12} className="shrink-0" />
            <span className="truncate">{problem.graphTitle ?? '行动图'}</span>
          </span>
        )}
        <Tooltip content={answerCountLabel}>
          <span className="relative z-10 ml-auto inline-flex shrink-0 items-center gap-1 tabular-nums" data-tooltip={answerCountLabel}>
            <MessageCircle size={12} />{problem.answerCount}
          </span>
        </Tooltip>
      </footer>
    </article>
  )
}
