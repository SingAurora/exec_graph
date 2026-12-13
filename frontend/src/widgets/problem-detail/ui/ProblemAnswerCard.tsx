import { ArrowUpRight, ChevronDown, ChevronUp, Sparkles } from 'lucide-react'
import { useState } from 'react'
import type { ActionDocumentMode } from '../../../entities/expression/model/node-types'
import {
  normalizeProblemKind,
  type ProblemAnswerView,
  type ProblemCitationSummary,
  type ProblemKind,
} from '../../../entities/problem/model/types'
import { formatFullPublicationTime, formatPublicationTime } from '../../../shared/lib/date'
import { Avatar } from '../../../shared/ui/Avatar'
import { MarkdownContent } from '../../../shared/ui/MarkdownContent'

const STANCE_META: Record<'adopt' | 'doubt' | 'reject', { label: string; cls: string }> = {
  adopt: { label: '认可', cls: 'border-adopt/30 bg-adopt/10 text-adopt' },
  doubt: { label: '质疑', cls: 'border-warning/30 bg-warning/10 text-warning' },
  reject: { label: '反对', cls: 'border-coral/30 bg-coral/10 text-coral' },
}

function getCitationTitle(cite: ProblemCitationSummary, nodeTitleByUuid?: ReadonlyMap<string, string>): string {
  const title = cite.sourceTitle?.trim() || nodeTitleByUuid?.get(cite.sourceUuid)?.trim()
  if (title) return title
  const firstLine = cite.snapshot
    .split(/\r?\n/)
    .map((line) => line.replace(/^[#>*\-\s]+/, '').trim())
    .find(Boolean)
  if (firstLine) return firstLine.length > 36 ? `${firstLine.slice(0, 36)}…` : firstLine
  return '查看被引用观点'
}

export type ProblemAnswerCardProps = {
  answer: ProblemAnswerView
  problemKind?: ProblemKind
  nodeTitleByUuid?: ReadonlyMap<string, string>
  isBestHighlight?: boolean
  defaultReasoningOpen?: boolean
  onOpenNode: (nodeUuid: string, mode?: ActionDocumentMode) => void
  onHoverNode?: (nodeUuid: string | null) => void
}

/** 单条问题回答卡片：正文为主，左竖线呈现引用演进脉络，底部以轻量注脚保留 AI 评优依据或规则核验理由。 */
export function ProblemAnswerCard({
  answer,
  problemKind,
  nodeTitleByUuid,
  isBestHighlight = false,
  defaultReasoningOpen = false,
  onOpenNode,
  onHoverNode,
}: ProblemAnswerCardProps) {
  const [reasoningOpen, setReasoningOpen] = useState(defaultReasoningOpen)
  const authorName = answer.author?.name ?? answer.authorUuid
  const isDiscuss = normalizeProblemKind(problemKind) === 'discuss'
  const summaryText = answer.reviewSummary.trim()
  const reasoningText = answer.reviewReasoningMarkdown.trim()
  // 交流型问题只展示简洁的符合理由，不展开冗长核验过程；定义型问题仅在推理链比摘要更详尽时提供展开。
  const hasDistinctReasoning = !isDiscuss && Boolean(reasoningText && reasoningText !== summaryText)
  const showReviewFootnote = Boolean(summaryText || (!isDiscuss && reasoningText))
  const reviewLabel = isDiscuss ? '规则核验' : '评优依据'

  return (
    <article
      className={
        isBestHighlight
          ? 'rounded-xl border border-signal/45 bg-surface p-5 shadow-xs transition-colors hover:border-signal/70'
          : 'rounded-xl border border-line bg-surface p-5 transition-colors hover:border-signal/45'
      }
      onMouseEnter={onHoverNode ? () => onHoverNode(answer.nodeUuid) : undefined}
      onMouseLeave={onHoverNode ? () => onHoverNode(null) : undefined}
    >
      <header className="flex flex-wrap items-center justify-between gap-2 pb-3">
        <div className="flex min-w-0 flex-wrap items-center gap-2 text-xs text-muted">
          <span className="inline-flex items-center gap-1.5 font-medium text-ink">
            <Avatar
              profile={answer.author}
              label={authorName.slice(0, 1)}
              size="small"
            />
            {authorName}
          </span>
          <span>·</span>
          <time dateTime={answer.createdAt} title={formatFullPublicationTime(answer.createdAt)}>
            {formatPublicationTime(answer.createdAt)}
          </time>
        </div>
        <button
          type="button"
          className="inline-flex shrink-0 cursor-pointer items-center gap-0.5 rounded border-0 bg-transparent p-0 text-xs text-muted transition-colors hover:text-signal"
          onClick={() => onOpenNode(answer.nodeUuid, 'expression')}
          title="查看此回答对应的观点详情"
        >
          查看观点
          <ArrowUpRight size={13} />
        </button>
      </header>

      <div>
        {answer.expressionTitle && (
          <h4 className="mb-2 text-base font-semibold leading-snug text-ink">{answer.expressionTitle}</h4>
        )}
        <MarkdownContent markdown={answer.expressionSnapshot} showImageCaptions={false} />
      </div>

      {answer.citations.length > 0 && (
        <div className="mt-4 grid gap-2.5 border-l-2 border-line pl-3.5" data-answer-citations>
          {answer.citations.map((cite) => {
            const stance = STANCE_META[cite.stance] ?? { label: cite.stance, cls: 'border-line bg-soft text-copy' }
            const sourceTitle = getCitationTitle(cite, nodeTitleByUuid)
            const sourceAuthorName = cite.sourceAuthor?.name?.trim()
            const opinionText = cite.opinion.trim()
            return (
              <div key={cite.sourceUuid} className="grid gap-1 text-xs leading-5">
                <div className="flex min-w-0 items-center gap-1.5">
                  <span className={`inline-flex shrink-0 items-center rounded-full border px-1.5 py-px text-[11px] font-medium leading-4 ${stance.cls}`}>
                    {stance.label}
                  </span>
                  <button
                    type="button"
                    className="min-w-0 truncate cursor-pointer border-0 bg-transparent p-0 text-left font-medium text-ink transition-colors hover:text-signal hover:underline"
                    onClick={() => onOpenNode(cite.sourceUuid, 'expression')}
                    title={sourceTitle}
                  >
                    {sourceTitle}
                  </button>
                  {sourceAuthorName && (
                    <span className="shrink-0 text-muted">（{sourceAuthorName}）</span>
                  )}
                </div>
                {opinionText && (
                  <p className="line-clamp-2 text-copy" title={opinionText} data-answer-citation-opinion>
                    {opinionText}
                  </p>
                )}
              </div>
            )
          })}
        </div>
      )}

      {showReviewFootnote && (
        <div className="mt-4 border-t border-line/60 pt-3" data-answer-review-footnote>
          <div className="flex items-start justify-between gap-3 text-xs leading-5">
            <div className="flex min-w-0 flex-1 items-start gap-1.5">
              <Sparkles size={13} className="mt-0.5 shrink-0 text-signal/80" />
              <span className="shrink-0 font-medium text-copy">{reviewLabel}</span>
              <p
                className={`min-w-0 flex-1 text-muted ${reasoningOpen ? '' : 'line-clamp-2'}`}
                title={summaryText || undefined}
                data-answer-review-summary
              >
                {summaryText || '已通过规则核验'}
              </p>
            </div>
            {hasDistinctReasoning && (
              <button
                type="button"
                className="inline-flex shrink-0 cursor-pointer items-center gap-0.5 border-0 bg-transparent p-0 text-xs text-muted transition-colors hover:text-signal"
                onClick={() => setReasoningOpen((open) => !open)}
                data-answer-review-toggle
              >
                {reasoningOpen ? '收起' : '详情'}
                {reasoningOpen ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
              </button>
            )}
          </div>
          {reasoningOpen && hasDistinctReasoning && (
            <div className="mt-2.5 rounded-lg bg-paper/80 px-3.5 py-2.5 text-xs" data-answer-review-detail>
              <div className="mb-2 flex items-center justify-between text-[11px] text-muted">
                <span>模型：{answer.reviewModel || '平台评审模型'}</span>
                <span>{isDiscuss ? '核验过程' : '评审推理链'}</span>
              </div>
              <MarkdownContent markdown={reasoningText} showImageCaptions={false} />
            </div>
          )}
        </div>
      )}
    </article>
  )
}
