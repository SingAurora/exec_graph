import { ArrowUpRight, Sparkles, Target } from 'lucide-react'

type ProblemSectionProps = {
  graphUuid: string
  problemUuid: string
  title: string
  reviewSummary?: string
  onOpenProblem?: (problemUuid: string) => void
  onNavigateAway?: () => void
}

/** 正文下方统一的「回应问题 + 规则核验」区块：与下方行动依据、引用观点卡片保持同一视觉层级。 */
export function ExpressionProblemSection({
  graphUuid,
  problemUuid,
  title,
  reviewSummary = '',
  onOpenProblem,
  onNavigateAway,
}: ProblemSectionProps) {
  const reviewText = reviewSummary.trim()
  const linkInner = (
    <>
      <span className="min-w-0 flex-1 text-sm font-medium leading-6 text-ink transition-colors group-hover:text-signal">
        {title}
      </span>
      <ArrowUpRight
        size={14}
        className="mt-1 shrink-0 -translate-x-1 text-muted opacity-0 transition-all duration-200 group-hover:translate-x-0 group-hover:text-signal group-hover:opacity-100"
      />
    </>
  )

  const linkClass = 'group flex w-full cursor-pointer items-start justify-between gap-2 rounded-xl px-4 py-3.5 text-left transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-signal'

  return (
    <section className="grid gap-2.5 border-t border-line/70 pt-6" data-expression-problem-section>
      <h3 className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted">
        <Target size={13} className="text-signal" />
        <span>回应问题</span>
      </h3>

      <div className="rounded-xl border border-line/80 bg-surface/65 transition-colors hover:border-signal/40 hover:bg-surface">
        {onOpenProblem ? (
          <button type="button" onClick={() => onOpenProblem(problemUuid)} className={linkClass}>
            {linkInner}
          </button>
        ) : (
          <a
            href={`#graph?${new URLSearchParams({ graphUuid, problemUuid }).toString()}`}
            onClick={onNavigateAway}
            className={linkClass}
          >
            {linkInner}
          </a>
        )}

        {reviewText && (
          <div className="border-t border-line/60 px-4 py-3" data-expression-problem-review>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-medium leading-4 text-muted">
              <Sparkles size={12} className="shrink-0 text-signal/80" />
              <span>规则核验</span>
            </div>
            <p
              className="mt-1.5 whitespace-pre-wrap break-words text-xs leading-6 text-copy"
              data-expression-problem-review-summary
            >
              {reviewText}
            </p>
          </div>
        )}
      </div>
    </section>
  )
}
