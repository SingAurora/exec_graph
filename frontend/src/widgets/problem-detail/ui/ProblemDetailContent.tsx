import { AlertCircle, Clock, Pencil, Sparkles, Trophy } from 'lucide-react'
import { useMemo, type ReactNode } from 'react'
import type { ActionDocumentMode, ActionNode } from '../../../entities/expression/model/node-types'
import {
  normalizeProblemKind,
  type ProblemAnswerPage,
  type ProblemAnswerView,
  type ProblemView,
} from '../../../entities/problem/model/types'
import { ProblemKindBadge } from '../../../entities/problem/ui/ProblemKindBadge'
import { MarkdownContent } from '../../../shared/ui/MarkdownContent'
import { Tooltip } from '../../../shared/ui/tooltip/Tooltip'
import { ProblemAnswerCard } from './ProblemAnswerCard'

export type ProblemDetailContentProps = {
  problem: ProblemView
  answers: ProblemAnswerPage
  actions: ActionNode[]
  currentUserUuid: string
  embedded?: boolean
  submittingReview?: boolean
  submitError?: string
  latestResult?: ProblemAnswerView
  onEditRule?: () => void
  followAction?: ReactNode
  onOpenNode: (nodeUuid: string, mode?: ActionDocumentMode) => void
  onHoverNode?: (nodeUuid: string | null) => void
  onEditExpressionForProblem: (node: ActionNode) => void
  onRetrySubmit?: () => void
  onPageChange?: (page: number) => void
}

/** 纯展示型问题详情主视图：展示置顶最佳/最新回答、推理链、空态与拒绝提示。 */
export function ProblemDetailContent({
  problem,
  answers,
  actions,
  currentUserUuid,
  embedded = false,
  submittingReview = false,
  submitError = '',
  latestResult,
  onEditRule,
  followAction,
  onOpenNode,
  onHoverNode,
  onEditExpressionForProblem,
  onRetrySubmit,
  onPageChange,
}: ProblemDetailContentProps) {
  const isProblemAuthor = Boolean(currentUserUuid && currentUserUuid === problem.authorUuid)
  const isDiscussProblem = normalizeProblemKind(problem.kind) === 'discuss'
  const nodeTitleByUuid = useMemo(() => {
    const map = new Map<string, string>()
    for (const node of actions) {
      const title = node.expressionTitle?.trim() || node.title?.trim()
      if (title) map.set(node.uuid, title)
    }
    return map
  }, [actions])
  const rejectedAnswer = latestResult?.reviewStatus === 'rejected'
    ? latestResult
    : answers.myRejected
  const rejectedNode = rejectedAnswer
    ? actions.find((item) => item.uuid === rejectedAnswer.nodeUuid)
    : undefined
  const showHeaderActions = Boolean(followAction || (isProblemAuthor && onEditRule))

  return (
    <div className={embedded ? 'grid gap-4 pb-4' : 'mx-auto grid max-w-[860px] gap-6 pb-16 pt-2'}>
      <section className={`rounded-xl border border-line bg-surface ${embedded ? 'p-4' : 'p-6'}`}>
        <h1 className="text-xl font-semibold leading-snug tracking-[-.02em] wrap-break-word text-ink">
          {problem.title}
        </h1>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
            <ProblemKindBadge kind={problem.kind} />
            <span>发起人 {problem.author?.name ?? problem.authorUuid}</span>
            <span>·</span>
            <span>{problem.answerCount} 条有效回答</span>
          </div>
          {showHeaderActions && (
            <div className="flex shrink-0 items-center gap-1.5">
              {followAction}
              {isProblemAuthor && onEditRule && (
                <Tooltip content="编辑问题" side="bottom">
                  <button
                    type="button"
                    title="编辑问题"
                    onClick={onEditRule}
                    className="inline-grid size-7 cursor-pointer place-items-center rounded-md border-0 bg-transparent text-muted transition hover:bg-soft hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal"
                  >
                    <Pencil size={15} />
                  </button>
                </Tooltip>
              )}
            </div>
          )}
        </div>

        <div className="mt-4 rounded-lg border border-line/80 bg-paper px-4 py-3">
          <div className="text-xs font-semibold text-ink">
            {isDiscussProblem ? '交流准入规则' : '回应与评优标准'}
          </div>
          <MarkdownContent markdown={problem.ruleText} className="mt-1 text-copy" />
        </div>
      </section>

      {submittingReview && (
        <div className="flex items-center gap-3 rounded-xl border border-signal/35 bg-signal-soft/60 px-5 py-4 text-sm text-signal">
          <Sparkles size={16} />
          <span>正在由 AI 对照问题规则与当前最佳回答执行评审，请稍候…</span>
        </div>
      )}

      {submitError && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-coral/40 bg-coral/5 px-5 py-3.5 text-sm text-coral">
          <span>{submitError}</span>
          {onRetrySubmit && (
            <button type="button" className="quiet-button" onClick={onRetrySubmit}>重试提交</button>
          )}
        </div>
      )}

      {latestResult && latestResult.reviewStatus === 'accepted' && (
        <div className="flex items-center gap-2.5 rounded-xl border border-emerald-600/35 bg-emerald-50/70 px-5 py-3.5 text-sm text-emerald-900">
          {isDiscussProblem ? <Clock size={16} /> : <Trophy size={16} />}
          <span>
            {latestResult.isCurrentBest
              ? (isDiscussProblem
                  ? '你的回答已通过规则校验，现已展示为最新回答。'
                  : '你的回答已通过校验，现已更新为当前最佳回答。')
              : '你的回答已通过规则校验并收入全部有效回答。'}
          </span>
        </div>
      )}

      {rejectedAnswer && (
        <section className="rounded-xl border border-coral/40 bg-coral/5 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-coral">
              <AlertCircle size={16} />
              <span>你最近提交的节点 {rejectedAnswer.nodeCode} 暂未通过规则评审</span>
            </div>
            {rejectedNode && (
              <button
                type="button"
                className="quiet-button"
                onClick={() => onEditExpressionForProblem(rejectedNode)}
              >
                <Pencil size={14} />
                修改观点后重新提交
              </button>
            )}
          </div>
          <p className="mt-2 text-sm text-ink">{rejectedAnswer.reviewSummary}</p>
          <div className="mt-3 rounded-lg border border-coral/25 bg-surface px-4 py-3">
            <div className="mb-1 text-xs font-medium text-muted">AI 评审详情</div>
            <MarkdownContent markdown={rejectedAnswer.reviewReasoningMarkdown} showImageCaptions={false} />
          </div>
        </section>
      )}

      <section className="grid gap-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-ink">
          {isDiscussProblem ? (
            <>
              <Clock size={16} className="text-adopt" />
              <span>最新回答</span>
            </>
          ) : (
            <>
              <Trophy size={16} className="text-signal" />
              <span>当前最佳回答</span>
            </>
          )}
        </div>
        {problem.bestAnswer ? (
          <ProblemAnswerCard
            answer={problem.bestAnswer}
            problemKind={problem.kind}
            nodeTitleByUuid={nodeTitleByUuid}
            isBestHighlight
            onOpenNode={onOpenNode}
            onHoverNode={onHoverNode}
          />
        ) : (
          <div className="rounded-xl border border-dashed border-line bg-surface/60 px-6 py-8 text-center">
            <p className="text-sm font-medium text-ink">
              {isDiscussProblem ? '暂无回答' : '暂无最佳回答'}
            </p>
            <p className="mt-1 text-xs text-muted">
              {isDiscussProblem
                ? '第 1 条通过问题规则校验的回答会展示在这里。'
                : '第 1 条通过问题规则校验的回答将自动成为当前最佳。'}
            </p>
          </div>
        )}
      </section>

      <section className="grid gap-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-ink">全部有效回答（{answers.total}）</h2>
        </div>
        {answers.items.length === 0 ? (
          <p className="rounded-xl border border-line bg-surface/60 px-6 py-8 text-center text-sm text-muted">
            尚无有效回答记录。
          </p>
        ) : (
          <div className="grid gap-3">
            {answers.items.map((answer) => (
              <ProblemAnswerCard
                key={answer.uuid}
                answer={answer}
                problemKind={problem.kind}
                nodeTitleByUuid={nodeTitleByUuid}
                onOpenNode={onOpenNode}
                onHoverNode={onHoverNode}
              />
            ))}
          </div>
        )}
        {onPageChange && (answers.page > 1 || answers.hasMore) && (
          <div className="flex justify-end gap-2 pt-2">
            {answers.page > 1 && (
              <button type="button" className="quiet-button" onClick={() => onPageChange(answers.page - 1)}>
                上一页
              </button>
            )}
            {answers.hasMore && (
              <button type="button" className="quiet-button" onClick={() => onPageChange(answers.page + 1)}>
                下一页
              </button>
            )}
          </div>
        )}
      </section>
    </div>
  )
}
