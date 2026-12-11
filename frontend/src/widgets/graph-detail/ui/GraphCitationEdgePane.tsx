import { ArrowLeft, Link2 } from 'lucide-react'
import type { ExpressionCitationStance, ExpressionCitationView } from '../../../entities/expression/model/types'
import { formatFullPublicationTime, formatPublicationTime } from '../../../shared/lib/date'

type Props = {
  citation: ExpressionCitationView
  onBack: () => void
  onOpenExpression: (expressionUuid: string) => void
}

const stanceMeta: Record<ExpressionCitationStance, { label: string; cls: string }> = {
  adopt: { label: '认可', cls: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300' },
  doubt: { label: '质疑', cls: 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300' },
  reject: { label: '反对', cls: 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300' },
}

/** 图详情右栏的引文边详情：展示双方表达、立场与具体观点，并可直达任一端表达全文。 */
export function GraphCitationEdgePane({ citation, onBack, onOpenExpression }: Props) {
  const badge = stanceMeta[citation.stance] ?? stanceMeta.adopt
  return (
    <div className="grid gap-5 py-1">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line/70 pb-3">
        <button type="button" className="text-button text-xs" onClick={onBack}>
          <ArrowLeft size={14} />
          返回列表
        </button>
        <div className="flex items-center gap-2 text-xs text-muted">
          <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${badge.cls}`}>
            立场：{badge.label}
          </span>
          <time dateTime={citation.createdAt} title={formatFullPublicationTime(citation.createdAt)}>
            {formatPublicationTime(citation.createdAt)}
          </time>
        </div>
      </div>

      <div className="flex items-center gap-1.5 text-xs text-muted">
        <Link2 size={13} className="shrink-0" />
        <span>
          <strong className="font-medium text-ink">{citation.targetAuthor?.name || '作者'}</strong>
          {' 引用了 '}
          <strong className="font-medium text-ink">{citation.sourceAuthor?.name || '他人'}</strong>
          {' 的表达'}
        </span>
      </div>

      {citation.opinion && (
        <section className="rounded-xl border border-line/80 bg-surface p-4">
          <h3 className="text-xs font-semibold text-muted">引用观点</h3>
          <p className="mt-1.5 text-sm leading-7 text-ink">{citation.opinion}</p>
        </section>
      )}

      <div className="grid gap-3">
        <button
          type="button"
          onClick={() => onOpenExpression(citation.sourceExpressionUuid)}
          className="group cursor-pointer rounded-xl border border-line/80 bg-surface p-4 text-left transition hover:border-signal/45 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal"
        >
          <div className="text-xs text-muted">被引用表达 · {citation.sourceAuthor?.name || '作者'}</div>
          <div className="mt-1 text-sm font-semibold leading-6 text-ink transition-colors group-hover:text-signal">
            {citation.sourceTitle || '无标题表达'}
          </div>
          {citation.sourceMarkdownExcerpt && (
            <p className="mt-1 line-clamp-2 text-xs leading-5 text-copy">{citation.sourceMarkdownExcerpt}</p>
          )}
        </button>

        <button
          type="button"
          onClick={() => onOpenExpression(citation.targetExpressionUuid)}
          className="group cursor-pointer rounded-xl border border-line/80 bg-surface p-4 text-left transition hover:border-signal/45 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal"
        >
          <div className="text-xs text-muted">发起引用的表达 · {citation.targetAuthor?.name || '作者'}</div>
          <div className="mt-1 text-sm font-semibold leading-6 text-ink transition-colors group-hover:text-signal">
            {citation.targetTitle || '无标题表达'}
          </div>
        </button>
      </div>
    </div>
  )
}
