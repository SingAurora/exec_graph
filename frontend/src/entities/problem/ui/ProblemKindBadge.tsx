import {
  normalizeProblemKind,
  PROBLEM_KIND_META,
  type ProblemKind,
} from '../model/types'

type Props = {
  kind?: ProblemKind
  className?: string
}

/** 问题类型轻徽标：统一区分「定义型」与「交流型」，在问题列表、关注页与详情页复用。 */
export function ProblemKindBadge({ kind, className = '' }: Props) {
  const normalized = normalizeProblemKind(kind)
  const meta = PROBLEM_KIND_META[normalized]
  const toneClass = normalized === 'discuss'
    ? 'border-adopt/35 bg-adopt/10 text-adopt'
    : 'border-signal/30 bg-signal-soft/70 text-signal'

  return (
    <span
      data-problem-kind={normalized}
      title={`${meta.label}：${meta.description}`}
      className={`inline-flex shrink-0 items-center rounded-full border px-2 py-0.5 text-[11px] font-medium leading-4 whitespace-nowrap ${toneClass} ${className}`.trim()}
    >
      {meta.label}
    </span>
  )
}
