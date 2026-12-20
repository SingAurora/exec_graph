import { ArrowUpRight, Footprints, Info, Link2, Waypoints } from 'lucide-react'
import { buildExpressionRefId } from '../../../entities/expression/lib/citation-refs'
import type { ExpressionCitationStance, ExpressionDetailView } from '../../../entities/expression/model/types'
import { formatFullPublicationTime, formatPublicationTime } from '../../../shared/lib/date'
import { getMarkdownSummary } from '../../../shared/lib/markdownSummary'

type TracePanelProps = {
  detail: ExpressionDetailView
  showIsolatedHint?: boolean
  refPrefix?: string
  highlightedRefCode?: string | null
  onOpenExpression: (expressionUuid: string) => void
  onNavigateAway?: () => void
}

const stanceMeta: Record<ExpressionCitationStance, { label: string; cls: string }> = {
  adopt: { label: '认可', cls: 'border-adopt/30 bg-adopt/10 text-adopt' },
  doubt: { label: '质疑', cls: 'border-warning/30 bg-warning/10 text-warning' },
  reject: { label: '反对', cls: 'border-coral/30 bg-coral/10 text-coral' },
}

function buildCrossGraphExpressionHref(graphUuid: string, expressionUuid: string): string {
  return `#graph?${new URLSearchParams({
    graphUuid,
    nodeUuid: expressionUuid,
    document: 'expression',
  }).toString()}`
}

/** 观点详情关联区：按行动依据、引用观点、被引用分小节平铺展示，空小节自动隐藏。 */
export function ExpressionTracePanel({
  detail,
  showIsolatedHint = true,
  refPrefix,
  highlightedRefCode,
  onOpenExpression,
  onNavigateAway,
}: TracePanelProps) {
  const hasInGraphCitation = detail.citations.some(
    (cite) => !cite.sourceGraphUuid || cite.sourceGraphUuid === detail.graphUuid,
  )
  const hasInGraphCitedBy = detail.citedBy.some(
    (cite) => !cite.targetGraphUuid || cite.targetGraphUuid === detail.graphUuid,
  )
  const isIsolatedInGraph = showIsolatedHint && !hasInGraphCitation && !hasInGraphCitedBy

  return (
    <div className="grid gap-6" data-expression-trace-panel>
      {detail.evidenceActions.length > 0 && (
        <section className="grid gap-2.5">
          <h3 className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted">
            <Footprints size={13} className="text-signal" />
            <span>行动依据</span>
            <span className="tabular-nums opacity-80">{detail.evidenceActions.length}</span>
          </h3>
          <div className="grid gap-2.5">
            {detail.evidenceActions.map((act, index) => {
              const summary = getMarkdownSummary(act.markdown)
              const code = `X${index + 1}`
              const isHighlighted = highlightedRefCode === code
              return (
                <a
                  key={act.uuid}
                  id={refPrefix ? buildExpressionRefId(refPrefix, code) : undefined}
                  data-ref-code={code}
                  href={`#action?actionUuid=${encodeURIComponent(act.uuid)}`}
                  onClick={onNavigateAway}
                  className={`group block rounded-xl border px-4 py-3.5 transition-all duration-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal ${
                    isHighlighted
                      ? 'border-signal bg-signal-soft/25 ring-2 ring-signal/25'
                      : 'border-line/80 bg-surface/65 hover:border-signal/40 hover:bg-surface'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-start gap-2">
                      <span className="mt-0.5 inline-grid h-5 min-w-6 shrink-0 place-items-center rounded border border-signal/25 bg-signal-soft/80 px-1.5 font-mono text-[11px] font-semibold leading-none text-signal">
                        {code}
                      </span>
                      <span className="min-w-0 text-sm font-medium leading-6 text-ink transition-colors group-hover:text-signal">
                        {act.title || '个人行动记录'}
                      </span>
                    </div>
                    <div className="flex shrink-0 items-center gap-2 pt-0.5 text-xs text-muted">
                      <time className="tabular-nums" dateTime={act.createdAt} title={formatFullPublicationTime(act.createdAt)}>
                        {formatPublicationTime(act.createdAt)}
                      </time>
                      <ArrowUpRight
                        size={14}
                        className="-translate-x-1 text-muted opacity-0 transition-all duration-200 group-hover:translate-x-0 group-hover:text-signal group-hover:opacity-100"
                      />
                    </div>
                  </div>
                  {summary && (
                    <p className="mt-1.5 line-clamp-2 text-xs leading-5 text-copy">{summary}</p>
                  )}
                </a>
              )
            })}
          </div>
        </section>
      )}

      {detail.citations.length > 0 && (
        <section className="grid gap-2.5">
          <h3 className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted">
            <Link2 size={13} className="text-signal" />
            <span>引用观点</span>
            <span className="tabular-nums opacity-80">{detail.citations.length}</span>
          </h3>
          <div className="grid gap-2.5">
            {detail.citations.map((cite, index) => {
              const badge = stanceMeta[cite.stance] ?? stanceMeta.adopt
              const isCrossGraph = Boolean(cite.sourceGraphUuid && cite.sourceGraphUuid !== detail.graphUuid)
              const code = `Y${index + 1}`
              const isHighlighted = highlightedRefCode === code
              const cardCls = `group block w-full rounded-xl border px-4 py-3.5 text-left transition-all duration-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal ${
                isHighlighted
                  ? 'border-signal bg-signal-soft/25 ring-2 ring-signal/25'
                  : 'border-line/80 bg-surface/65 hover:border-signal/40 hover:bg-surface'
              }`
              const cardBody = (
                <>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-start gap-2">
                      <span className="mt-0.5 inline-grid h-5 min-w-6 shrink-0 place-items-center rounded border border-line bg-soft px-1.5 font-mono text-[11px] font-semibold leading-none text-ink/85">
                        {code}
                      </span>
                      <span className="min-w-0 text-sm font-medium leading-6 text-ink transition-colors group-hover:text-signal">
                        {cite.sourceTitle || '查看被引用的观点'}
                      </span>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5 pt-0.5">
                      <span className={`rounded-full border px-2 py-0.5 text-[11px] font-medium leading-4 ${badge.cls}`}>
                        {badge.label}
                      </span>
                      <ArrowUpRight
                        size={14}
                        className="-translate-x-1 text-muted opacity-0 transition-all duration-200 group-hover:translate-x-0 group-hover:text-signal group-hover:opacity-100"
                      />
                    </div>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted">
                    <span>被引用 · {cite.sourceAuthor?.name || '他人作者'}</span>
                    {isCrossGraph && (
                      <span className="inline-flex max-w-full items-center gap-1 truncate rounded bg-soft px-1.5 py-0 text-[10px] leading-4 text-muted">
                        <Waypoints size={10} className="shrink-0 text-signal/80" />
                        <span className="truncate">跨图来自《{cite.sourceGraphTitle || '其他引文图'}》</span>
                      </span>
                    )}
                  </div>
                  {cite.opinion && (
                    <div className="mt-2 flex items-start gap-2">
                      <span className="mt-0.5 inline-flex shrink-0 items-center rounded border border-line/80 bg-soft/80 px-1.5 py-0.5 text-[11px] font-medium leading-4 text-muted">
                        理由
                      </span>
                      <p className="min-w-0 flex-1 whitespace-pre-wrap break-words text-xs leading-5 text-copy">
                        {cite.opinion}
                      </p>
                    </div>
                  )}
                </>
              )
              if (isCrossGraph && cite.sourceGraphUuid) {
                return (
                  <a
                    key={cite.uuid}
                    id={refPrefix ? buildExpressionRefId(refPrefix, code) : undefined}
                    data-ref-code={code}
                    href={buildCrossGraphExpressionHref(cite.sourceGraphUuid, cite.sourceExpressionUuid)}
                    onClick={onNavigateAway}
                    data-cross-graph-citation-link
                    className={cardCls}
                  >
                    {cardBody}
                  </a>
                )
              }
              return (
                <button
                  key={cite.uuid}
                  id={refPrefix ? buildExpressionRefId(refPrefix, code) : undefined}
                  data-ref-code={code}
                  type="button"
                  onClick={() => onOpenExpression(cite.sourceExpressionUuid)}
                  className={`${cardCls} cursor-pointer`}
                >
                  {cardBody}
                </button>
              )
            })}
          </div>
        </section>
      )}

      {detail.citedBy.length > 0 && (
        <section className="grid gap-2.5">
          <h3 className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted">
            <Link2 size={13} className="text-signal" />
            <span>被引用</span>
            <span className="tabular-nums opacity-80">{detail.citedBy.length}</span>
          </h3>
          <div className="grid gap-2.5">
            {detail.citedBy.map((cite) => {
              const badge = stanceMeta[cite.stance] ?? stanceMeta.adopt
              const isCrossGraph = Boolean(cite.targetGraphUuid && cite.targetGraphUuid !== detail.graphUuid)
              const cardBody = (
                <>
                  <div className="flex items-start justify-between gap-2">
                    <span className="min-w-0 text-sm font-medium leading-6 text-ink transition-colors group-hover:text-signal">
                      {cite.targetTitle || '查看引用方观点'}
                    </span>
                    <div className="flex shrink-0 items-center gap-1.5 pt-0.5">
                      <span className={`rounded-full border px-2 py-0.5 text-[11px] font-medium leading-4 ${badge.cls}`}>
                        {badge.label}
                      </span>
                      <ArrowUpRight
                        size={14}
                        className="-translate-x-1 text-muted opacity-0 transition-all duration-200 group-hover:translate-x-0 group-hover:text-signal group-hover:opacity-100"
                      />
                    </div>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted">
                    <span>引用方 · {cite.targetAuthor?.name || '他人作者'}</span>
                    {isCrossGraph && (
                      <span className="inline-flex max-w-full items-center gap-1 truncate rounded bg-soft px-1.5 py-0 text-[10px] leading-4 text-muted">
                        <Waypoints size={10} className="shrink-0 text-signal/80" />
                        <span className="truncate">跨图来自《{cite.targetGraphTitle || '其他引文图'}》</span>
                      </span>
                    )}
                  </div>
                  {cite.opinion && (
                    <div className="mt-2 flex items-start gap-2">
                      <span className="mt-0.5 inline-flex shrink-0 items-center rounded border border-line/80 bg-soft/80 px-1.5 py-0.5 text-[11px] font-medium leading-4 text-muted">
                        理由
                      </span>
                      <p className="min-w-0 flex-1 whitespace-pre-wrap break-words text-xs leading-5 text-copy">
                        {cite.opinion}
                      </p>
                    </div>
                  )}
                </>
              )
              if (isCrossGraph && cite.targetGraphUuid) {
                return (
                  <a
                    key={cite.uuid}
                    href={buildCrossGraphExpressionHref(cite.targetGraphUuid, cite.targetExpressionUuid)}
                    onClick={onNavigateAway}
                    data-cross-graph-cited-by-link
                    className="group block w-full rounded-xl border border-line/80 bg-surface/65 px-4 py-3.5 text-left transition-all hover:border-signal/40 hover:bg-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal"
                  >
                    {cardBody}
                  </a>
                )
              }
              return (
                <button
                  key={cite.uuid}
                  type="button"
                  onClick={() => onOpenExpression(cite.targetExpressionUuid)}
                  className="group block w-full cursor-pointer rounded-xl border border-line/80 bg-surface/65 px-4 py-3.5 text-left transition-all hover:border-signal/40 hover:bg-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal"
                >
                  {cardBody}
                </button>
              )
            })}
          </div>
        </section>
      )}

      {isIsolatedInGraph && (
        <p
          data-trace-isolated-graph-hint
          className="flex items-start gap-1.5 rounded-lg border border-line/70 bg-surface/60 px-3 py-2 text-xs leading-5 text-muted"
        >
          <Info size={13} className="mt-0.5 shrink-0 text-signal/80" />
          <span>当前观点暂未与本引文图内其他观点建立引用连接，因此未在左侧关系图中展示。</span>
        </p>
      )}
    </div>
  )
}
