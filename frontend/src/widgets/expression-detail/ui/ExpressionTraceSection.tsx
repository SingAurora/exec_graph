import { ArrowUpRight, Footprints, Link2, Sparkles } from 'lucide-react'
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

/** 观点详情「依据与引用」Tab 内容：按行动依据、引用观点、被引用分小节平铺展示，空小节自动隐藏。 */
export function ExpressionTracePanel({
  detail,
  onOpenExpression,
  onNavigateAway,
}: TracePanelProps) {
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
              return (
                <button
                  key={cite.uuid}
                  type="button"
                  onClick={() => onOpenExpression(cite.sourceExpressionUuid)}
                  className="group block w-full cursor-pointer rounded-xl border border-line/80 bg-surface/65 px-4 py-3.5 text-left transition-all hover:border-signal/40 hover:bg-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal"
                >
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
                  <p className="mt-1 text-xs text-muted">被引用 · {cite.sourceAuthor?.name || '他人作者'}</p>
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
              return (
                <button
                  key={cite.uuid}
                  type="button"
                  onClick={() => onOpenExpression(cite.targetExpressionUuid)}
                  className="group block w-full cursor-pointer rounded-xl border border-line/80 bg-surface/65 px-4 py-3.5 text-left transition-all hover:border-signal/40 hover:bg-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal"
                >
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
                  <p className="mt-1 text-xs text-muted">引用方 · {cite.targetAuthor?.name || '他人作者'}</p>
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
                </button>
              )
            })}
          </div>
        </section>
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
