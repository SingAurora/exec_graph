import { ArrowUpRight, ChevronDown, ChevronUp, Footprints, Link2, MessageSquareText } from 'lucide-react'
import { useState } from 'react'
import type { ExpressionCitationStance, ExpressionDetailView } from '../../../entities/expression/model/types'
import { formatFullPublicationTime, formatPublicationTime } from '../../../shared/lib/date'
import { getMarkdownSummary } from '../../../shared/lib/markdownSummary'
import { MarkdownContent } from '../../../shared/ui/MarkdownContent'

export type TraceTab = 'evidence' | 'citations' | 'citedBy' | 'conversation'

type Props = {
  detail: ExpressionDetailView
  initialTab?: TraceTab | null
  onOpenExpression: (expressionUuid: string) => void
  onNavigateAway?: () => void
}

const stanceMeta: Record<ExpressionCitationStance, { label: string; cls: string }> = {
  adopt: { label: '认可', cls: 'border-adopt/30 bg-adopt/10 text-adopt' },
  doubt: { label: '质疑', cls: 'border-warning/30 bg-warning/10 text-warning' },
  reject: { label: '反对', cls: 'border-coral/30 bg-coral/10 text-coral' },
}

/** 观点详情底部的溯源按需展开区：只展示有内容的条目，行动依据以摘要卡片呈现，引用与被引用支持整卡跳转。 */
export function ExpressionTraceSection({
  detail,
  initialTab = null,
  onOpenExpression,
  onNavigateAway,
}: Props) {
  const [expandedTab, setExpandedTab] = useState<TraceTab | null>(initialTab)

  const allTabs: Array<{ key: TraceTab; label: string; count: number; icon: typeof Footprints }> = [
    { key: 'evidence', label: '行动依据', count: detail.evidenceActions.length, icon: Footprints },
    { key: 'citations', label: '引用观点', count: detail.citations.length, icon: Link2 },
    { key: 'citedBy', label: '被引用', count: detail.citedBy.length, icon: Link2 },
    { key: 'conversation', label: 'AI 对话', count: detail.messages.length, icon: MessageSquareText },
  ]
  const tabs = allTabs.filter((item) => item.count > 0)

  if (tabs.length === 0) return null

  const activeTab = expandedTab && tabs.some((item) => item.key === expandedTab) ? expandedTab : null
  const toggleTab = (next: TraceTab) => {
    setExpandedTab((curr) => (curr === next ? null : next))
  }

  return (
    <section className="border-t border-line/70 pt-5" data-expression-trace>
      <div className="flex flex-wrap items-center gap-2">
        {tabs.map((tab) => {
          const Icon = tab.icon
          const active = activeTab === tab.key
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => toggleTab(tab.key)}
              data-active={active}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal ${active ? 'border-signal/40 bg-signal-soft text-signal' : 'border-line bg-paper text-muted hover:border-signal/30 hover:text-ink'}`}
            >
              <Icon size={13} />
              <span>{tab.label}</span>
              <span className="tabular-nums opacity-80">{tab.count}</span>
              {active ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
            </button>
          )
        })}
      </div>

      {activeTab === 'evidence' && (
        <div className="mt-3.5 grid gap-2.5">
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
      )}

      {activeTab === 'citations' && (
        <div className="mt-3.5 grid gap-2.5">
          {detail.citations.map((cite) => {
            const badge = stanceMeta[cite.stance] ?? stanceMeta.adopt
            return (
              <button
                key={cite.uuid}
                type="button"
                onClick={() => { setExpandedTab(null); onOpenExpression(cite.sourceExpressionUuid) }}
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
      )}

      {activeTab === 'citedBy' && (
        <div className="mt-3.5 grid gap-2.5">
          {detail.citedBy.map((cite) => {
            const badge = stanceMeta[cite.stance] ?? stanceMeta.adopt
            return (
              <button
                key={cite.uuid}
                type="button"
                onClick={() => { setExpandedTab(null); onOpenExpression(cite.targetExpressionUuid) }}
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
      )}

      {activeTab === 'conversation' && (
        <div className="mt-3.5 grid gap-2.5">
          {detail.model && (
            <p className="text-[11px] text-muted">生成模型：{detail.model}</p>
          )}
          {detail.messages.map((msg) => (
            <div
              key={msg.uuid}
              className={`rounded-xl border px-3.5 py-3 text-xs leading-6 ${msg.speaker === 'user' ? 'border-line/80 bg-paper text-ink' : 'border-signal/25 bg-signal-soft/35 text-ink'}`}
            >
              <div className="mb-1.5 flex items-center justify-between text-[11px] font-medium text-muted">
                <span>{msg.speaker === 'user' ? (detail.author?.name ?? '作者') : `固定 AI${detail.model ? ` · ${detail.model}` : ''}`}</span>
                <time className="tabular-nums" dateTime={msg.createdAt} title={formatFullPublicationTime(msg.createdAt)}>
                  {formatPublicationTime(msg.createdAt)}
                </time>
              </div>
              <MarkdownContent markdown={msg.body} />
            </div>
          ))}
        </div>
      )}
    </section>
  )
}
