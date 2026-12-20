import { ArrowUpRight, Sparkles, Target } from 'lucide-react'

type ProblemBannerProps = {
  graphUuid: string
  problemUuid: string
  title: string
  beatsCurrentBest?: boolean
  onOpenProblem?: (problemUuid: string) => void
  onNavigateAway?: () => void
}

/** 观点顶部统一的「回应问题」语境条：支持点击跳转问题详情核对规则。 */
export function ExpressionProblemBanner({
  graphUuid,
  problemUuid,
  title,
  beatsCurrentBest = false,
  onOpenProblem,
  onNavigateAway,
}: ProblemBannerProps) {
  const inner = (
    <>
      <span className="flex min-w-0 items-center gap-1.5">
        <Target size={13} className="shrink-0 text-signal" />
        <span className="shrink-0 text-muted">回应问题 ·</span>
        <span className="min-w-0 truncate font-medium text-ink transition-colors group-hover:text-signal">
          {title}
        </span>
        {beatsCurrentBest && (
          <span className="shrink-0 rounded-full border border-signal/30 bg-signal-soft px-2 py-0.5 text-[10px] font-medium leading-4 text-signal">
            评估超越最佳
          </span>
        )}
      </span>
      <ArrowUpRight size={13} className="shrink-0 text-muted transition-colors group-hover:text-signal" />
    </>
  )

  const cls = 'group flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg border border-line/75 bg-soft/55 px-3 py-2 text-left text-xs transition hover:border-signal/40 hover:bg-signal-soft/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal'

  if (onOpenProblem) {
    return (
      <button type="button" onClick={() => onOpenProblem(problemUuid)} className={cls}>
        {inner}
      </button>
    )
  }

  return (
    <a
      href={`#graph?${new URLSearchParams({ graphUuid, problemUuid }).toString()}`}
      onClick={onNavigateAway}
      className={cls}
    >
      {inner}
    </a>
  )
}

/** 观点正文底部统一的「规则核验」轻量尾注：遵循全站语义色板，兼容明暗主题。 */
export function ExpressionRuleReviewSection({ summary }: { summary: string }) {
  const text = summary.trim()
  if (!text) return null
  return (
    <section className="border-t border-line/70 pt-4" data-expression-problem-review>
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-copy">
        <Sparkles size={13} className="shrink-0 text-signal/80" />
        规则核验
      </span>
      <p className="mt-1.5 whitespace-pre-wrap break-words text-xs leading-6 text-copy" data-expression-problem-review-summary>
        {text}
      </p>
    </section>
  )
}
