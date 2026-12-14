import { Check, Waypoints } from 'lucide-react'
import { EXPRESSION_MAX_CITATIONS } from '../../../entities/expression/model/limits'
import type { ExpressionView } from '../../../entities/expression/model/types'
import { formatFullPublicationTime, formatPublicationTime } from '../../../shared/lib/date'
import { getMarkdownSummary } from '../../../shared/lib/markdownSummary'
import { Avatar } from '../../../shared/ui/Avatar'

type Props = {
  expression: ExpressionView
  checked: boolean
  disabled: boolean
  isSelf: boolean
  isCrossGraph: boolean
  onToggle: (expression: ExpressionView) => void
}

/** 引用选择弹窗中的单条候选观点行：展示作者、本人/跨图标识、私有标签与正文摘要。 */
export function CitationPickerRow({
  expression,
  checked,
  disabled,
  isSelf,
  isCrossGraph,
  onToggle,
}: Props) {
  const authorName = expression.author?.name?.trim() || expression.authorUuid
  const summary = getMarkdownSummary(expression.markdown)

  return (
    <button
      type="button"
      disabled={disabled}
      title={disabled ? `最多引用 ${EXPRESSION_MAX_CITATIONS} 条观点` : undefined}
      data-checked={checked}
      data-cross-graph={isCrossGraph ? 'true' : undefined}
      onClick={() => onToggle(expression)}
      className={`flex w-full min-w-0 items-start gap-3 overflow-hidden rounded-xl border px-3.5 py-2.5 text-left transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal ${checked ? 'cursor-pointer border-signal/50 bg-signal-soft/45' : disabled ? 'cursor-not-allowed border-line/60 bg-paper/60 opacity-50' : 'cursor-pointer border-line/80 bg-paper hover:border-signal/30'}`}
    >
      <span className={`mt-0.5 grid size-4 shrink-0 place-items-center rounded border transition-colors ${checked ? 'border-signal bg-signal text-white' : 'border-line bg-surface'}`}>
        {checked && <Check size={11} strokeWidth={2.6} />}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-1.5">
            <Avatar
              profile={{ name: authorName, avatar: expression.author?.avatar ?? '' }}
              size="tiny"
              shape="circle"
            />
            <span className="min-w-0 truncate text-xs font-medium text-copy">
              {authorName}
            </span>
            {isSelf && (
              <span className="shrink-0 rounded bg-soft px-1.5 py-0.5 text-[10px] font-medium text-signal">本人</span>
            )}
          </div>
          <time
            className="shrink-0 text-[11px] tabular-nums text-muted"
            dateTime={expression.createdAt}
            title={formatFullPublicationTime(expression.createdAt)}
          >
            {formatPublicationTime(expression.createdAt)}
          </time>
        </div>
        <p className="mt-1.5 truncate text-sm font-medium leading-5 text-ink">
          {expression.title || summary.slice(0, 32) || '观点'}
        </p>
        {(isCrossGraph && expression.graphTitle) || (expression.myTags?.length ?? 0) > 0 ? (
          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            {isCrossGraph && expression.graphTitle && (
              <span className="inline-flex max-w-full items-center gap-1 truncate rounded bg-soft px-1.5 py-0 text-[10px] leading-4 text-muted">
                <Waypoints size={10} className="shrink-0 text-signal/80" />
                <span className="truncate">来自《{expression.graphTitle}》</span>
              </span>
            )}
            {(expression.myTags ?? []).map((tag) => (
              <span
                key={tag}
                className="inline-flex items-center rounded-full border border-signal/25 bg-signal-soft/55 px-1.5 py-0 text-[10px] leading-4 text-signal"
              >
                #{tag}
              </span>
            ))}
          </div>
        ) : null}
        {summary && (
          <p className="mt-1 line-clamp-2 break-words text-xs leading-5 text-muted">{summary}</p>
        )}
      </div>
    </button>
  )
}
