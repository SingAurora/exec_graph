import { ArrowUpRight, Footprints, Info, Link2, Sparkles, Waypoints } from 'lucide-react'
import type { ExpressionCitationStance, ExpressionDetailView } from '../../../entities/expression/model/types'
import { formatFullPublicationTime, formatPublicationTime } from '../../../shared/lib/date'
import { getMarkdownSummary } from '../../../shared/lib/markdownSummary'
import { MarkdownContent } from '../../../shared/ui/MarkdownContent'

type TracePanelProps = {
  detail: ExpressionDetailView
  onOpenExpression: (expressionUuid: string) => void
  onNavigateAway?: () => void
}

type ConversationPanelProps = {
  detail: ExpressionDetailView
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

/** 观点详情「关联」Tab 内容：按行动依据、引用观点、被引用分小节平铺展示，空小节自动隐藏。 */
export function ExpressionTracePanel({
  detail,
  onOpenExpression,
  onNavigateAway,
}: TracePanelProps) {
  const hasInGraphCitation = detail.citations.some(
    (cite) => !cite.sourceGraphUuid || cite.sourceGraphUuid === detail.graphUuid,
  )
  const hasInGraphCitedBy = detail.citedBy.some(
    (cite) => !cite.targetGraphUuid || cite.targetGraphUuid === detail.graphUuid,
  )
  const isIsolatedInGraph = !hasInGraphCitation && !hasInGraphCitedBy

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
            {detail.evidenceActions.map((act) => {
              const summary = getMarkdownSummary(act.markdown)
              return (
                <a
                  key={act.uuid}
                  href={`#action?actionUuid=${encodeURIComponent(act.uuid)}`}
                  onClick={onNavigateAway}
                  className="group block rounded-xl border border-line/80 bg-surface/65 px-4 py-3.5 transition-all hover:border-signal/40 hover:bg-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="min-w-0 text-sm font-medium leading-6 text-ink transition-colors group-hover:text-signal">
                      {act.title || '个人行动记录'}
                    </span>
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
            {detail.citations.map((cite) => {
              const badge = stanceMeta[cite.stance] ?? stanceMeta.adopt
              const isCrossGraph = Boolean(cite.sourceGraphUuid && cite.sourceGraphUuid !== detail.graphUuid)
              const cardBody = (
                <>
                  <div className="flex items-start justify-between gap-2">
                    <span className="min-w-0 text-sm font-medium leading-6 text-ink transition-colors group-hover:text-signal">
                      {cite.sourceTitle || '查看被引用的观点'}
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
                    href={buildCrossGraphExpressionHref(cite.sourceGraphUuid, cite.sourceExpressionUuid)}
                    onClick={onNavigateAway}
                    data-cross-graph-citation-link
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
                  onClick={() => onOpenExpression(cite.sourceExpressionUuid)}
                  className="group block w-full cursor-pointer rounded-xl border border-line/80 bg-surface/65 px-4 py-3.5 text-left transition-all hover:border-signal/40 hover:bg-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal"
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

/** 观点详情「AI 对话」Tab 内容：作者消息保留靠右气泡，AI 回复无气泡占满整行，便于舒适阅读长文与 Markdown。 */
export function ExpressionConversationPanel({ detail }: ConversationPanelProps) {
  const authorName = detail.author?.name ?? '作者'
  return (
    <div className="grid gap-5" data-expression-conversation-panel>
      {detail.model && (
        <div className="flex items-center justify-center">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-line/70 bg-soft/65 px-2.5 py-0.5 text-[11px] text-muted">
            <Sparkles size={11} className="text-signal" />
            生成模型：{detail.model}
          </span>
        </div>
      )}

      <div className="grid gap-5">
        {detail.messages.map((msg) => {
          const isUser = msg.speaker === 'user'
          if (isUser) {
            return (
              <div
                key={msg.uuid}
                data-chat-side="right"
                data-chat-bubble="true"
                className="flex flex-col items-end gap-1"
              >
                <div className="flex flex-row-reverse items-center gap-1.5 px-1 text-[11px] text-muted">
                  <span className="font-medium">{authorName}</span>
                  <time className="tabular-nums opacity-80" dateTime={msg.createdAt} title={formatFullPublicationTime(msg.createdAt)}>
                    {formatPublicationTime(msg.createdAt)}
                  </time>
                </div>
                <div className="max-w-[82%] rounded-2xl rounded-br-sm border border-signal/20 bg-signal-soft/80 px-3.5 py-2.5 text-[13px] leading-6 text-ink">
                  <MarkdownContent markdown={msg.body} />
                </div>
              </div>
            )
          }

          return (
            <div
              key={msg.uuid}
              data-chat-side="left"
              data-chat-bubble="false"
              className="grid w-full gap-1.5"
            >
              <div className="flex items-center gap-1.5 text-[11px] text-muted">
                <span className="inline-flex items-center gap-1 font-medium text-copy">
                  <Sparkles size={12} className="text-signal" />
                  AI
                </span>
                <time className="tabular-nums opacity-80" dateTime={msg.createdAt} title={formatFullPublicationTime(msg.createdAt)}>
                  {formatPublicationTime(msg.createdAt)}
                </time>
              </div>
              <div className="min-w-0 w-full text-[14px] leading-[1.8] text-ink">
                <MarkdownContent markdown={msg.body} />
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
