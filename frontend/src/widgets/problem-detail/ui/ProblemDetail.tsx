import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  AlertCircle,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Pencil,
  Send,
  Sparkles,
  Trophy,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { followingTabKeys } from '../../../entities/following/api/following'
import { readProblemNotifications } from '../../../entities/notification/api/notifications'
import { setCurrentRouteTitle } from '../../../shared/lib/navigation'
import type { ActionDocumentMode, ActionNode } from '../../../entities/action/model/types'
import {
  problemKeys,
  readProblem,
  readProblemAnswers,
  submitProblemAnswer,
  updateProblem,
} from '../../../entities/problem/api/problems'
import {
  normalizeProblemKind,
  type ProblemAnswerPage,
  type ProblemAnswerView,
  type ProblemView,
} from '../../../entities/problem/model/types'
import { ProblemKindBadge } from '../../../entities/problem/ui/ProblemKindBadge'
import type { Graph } from '../../../entities/graph/model/types'
import type { UserProfile } from '../../../entities/profile/model/types'
import { CreateProblemDialog, type ProblemFormValues } from '../../../features/problem/ui/CreateProblemDialog'
import { RespondProblemDialog } from '../../../features/problem/ui/RespondProblemDialog'
import { FollowButton } from '../../../features/follow/ui/FollowButton'
import { formatFullPublicationTime, formatPublicationTime } from '../../../shared/lib/date'
import { Avatar } from '../../../shared/ui/Avatar'
import { ListSkeleton } from '../../../shared/ui/ListSkeleton'
import { MarkdownContent } from '../../../shared/ui/MarkdownContent'
import type { ReactNode } from 'react'

const stanceLabels: Record<'adopt' | 'doubt' | 'reject', string> = {
  adopt: '认可',
  doubt: '质疑',
  reject: '反对',
}

type AnswerCardProps = {
  answer: ProblemAnswerView
  isBestHighlight?: boolean
  defaultReasoningOpen?: boolean
  onOpenNode: (nodeUuid: string, mode?: ActionDocumentMode) => void
}

/** 单条回答评审卡片：展示表达快照、引用立场以及可展开的透明 AI 评审推理链。 */
export function ProblemAnswerCard({
  answer,
  isBestHighlight = false,
  defaultReasoningOpen = false,
  onOpenNode,
}: AnswerCardProps) {
  const [reasoningOpen, setReasoningOpen] = useState(defaultReasoningOpen)
  const authorName = answer.author?.name ?? answer.authorUuid

  return (
    <article
      className={
        isBestHighlight
          ? 'rounded-xl border border-signal/45 bg-surface p-5 shadow-xs'
          : 'rounded-xl border border-line bg-surface p-5'
      }
    >
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-line/70 pb-3">
        <div className="flex flex-wrap items-center gap-2.5 text-xs text-muted">
          {answer.bestGeneration > 0 && (
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-medium ${
                answer.isCurrentBest
                  ? 'bg-signal text-white'
                  : 'bg-signal-soft text-signal'
              }`}
            >
              <Trophy size={12} />
              {answer.isCurrentBest
                ? `第 ${answer.bestGeneration} 代当前最佳`
                : `曾任第 ${answer.bestGeneration} 代最佳`}
            </span>
          )}
          <span className="inline-flex items-center gap-1.5 font-medium text-ink">
            <Avatar
              profile={answer.author}
              label={authorName.slice(0, 1)}
              size="small"
            />
            {authorName}
          </span>
          <button
            type="button"
            className="inline-flex items-center gap-1 rounded border-0 bg-transparent p-0 text-xs font-medium text-signal hover:underline"
            onClick={() => onOpenNode(answer.nodeUuid, 'expression')}
            title="在引文图中查看此节点"
          >
            节点 {answer.nodeCode}
            <ExternalLink size={12} />
          </button>
          <time dateTime={answer.createdAt} title={formatFullPublicationTime(answer.createdAt)}>
            {formatPublicationTime(answer.createdAt)}
          </time>
        </div>
      </header>

      <div className="mt-4">
        {answer.expressionTitle && (
          <h4 className="mb-2 text-base font-semibold text-ink">{answer.expressionTitle}</h4>
        )}
        <MarkdownContent markdown={answer.expressionSnapshot} showImageCaptions={false} />
      </div>

      {answer.citations.length > 0 && (
        <div className="mt-4 grid gap-2 rounded-lg border border-line/70 bg-paper px-3.5 py-3">
          <span className="text-xs font-medium text-muted">引用与立场</span>
          <div className="grid gap-1.5">
            {answer.citations.map((cite) => (
              <div key={cite.sourceUuid} className="flex flex-wrap items-baseline gap-2 text-xs leading-5">
                <span className="rounded bg-soft px-1.5 py-0.5 font-medium text-copy">
                  {stanceLabels[cite.stance] ?? cite.stance}
                </span>
                <button
                  type="button"
                  className="border-0 bg-transparent p-0 font-medium text-signal hover:underline"
                  onClick={() => onOpenNode(cite.sourceUuid, 'expression')}
                >
                  节点 {cite.sourceCode}
                </button>
                <span className="min-w-0 flex-1 text-copy">{cite.opinion}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="mt-4 rounded-lg border border-line/80 bg-soft/45 px-3.5 py-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 flex-1 items-center gap-2 text-xs">
            <Sparkles size={13} className="shrink-0 text-signal" />
            <span className="font-medium text-ink">AI 评审结论：</span>
            <span className="min-w-0 flex-1 text-copy">{answer.reviewSummary}</span>
          </div>
          <button
            type="button"
            className="inline-flex shrink-0 items-center gap-1 border-0 bg-transparent p-0 text-xs font-medium text-signal hover:underline"
            onClick={() => setReasoningOpen((open) => !open)}
          >
            {reasoningOpen ? '收起推理链' : '展开 AI 推理链'}
            {reasoningOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
          </button>
        </div>
        {reasoningOpen && (
          <div className="mt-3 border-t border-line/70 pt-3">
            <div className="mb-2 flex items-center justify-between text-[11px] text-muted">
              <span>模型：{answer.reviewModel || '平台评审模型'}</span>
              <span>评审推理链</span>
            </div>
            <MarkdownContent markdown={answer.reviewReasoningMarkdown} showImageCaptions={false} />
          </div>
        )}
      </div>
    </article>
  )
}

type ProblemDetailContentProps = {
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
  onOpenRespond: () => void
  onOpenNode: (nodeUuid: string, mode?: ActionDocumentMode) => void
  onEditExpressionForProblem: (node: ActionNode) => void
  onRetrySubmit?: () => void
  onPageChange?: (page: number) => void
}

/** 纯展示型问题详情主视图：方便独立测试置顶最佳回答、推理链、空态与拒绝提示。 */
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
  onOpenRespond,
  onOpenNode,
  onEditExpressionForProblem,
  onRetrySubmit,
  onPageChange,
}: ProblemDetailContentProps) {
  const isAuthenticated = Boolean(currentUserUuid)
  const isProblemAuthor = Boolean(currentUserUuid && currentUserUuid === problem.authorUuid)
  const isDiscussProblem = normalizeProblemKind(problem.kind) === 'discuss'
  const rejectedAnswer = latestResult?.reviewStatus === 'rejected'
    ? latestResult
    : answers.myRejected
  const rejectedNode = rejectedAnswer
    ? actions.find((item) => item.uuid === rejectedAnswer.nodeUuid)
    : undefined
  const showHeaderActions = Boolean(followAction || (isProblemAuthor && onEditRule) || isAuthenticated)

  return (
    <div className={embedded ? 'grid gap-4 pb-4' : 'mx-auto grid max-w-[860px] gap-6 pb-16 pt-2'}>
      {/* ── 问题头与演进规则 ── */}
      <section className={`rounded-xl border border-line bg-surface ${embedded ? 'p-4' : 'p-6'}`}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
              <ProblemKindBadge kind={problem.kind} />
              <span>发起人 {problem.author?.name ?? problem.authorUuid}</span>
              <span>·</span>
              <span>{problem.answerCount} 条有效回答</span>
            </div>
            <h1 className="mt-2.5 text-xl font-semibold leading-snug tracking-[-.02em] text-ink">
              {problem.title}
            </h1>
          </div>
          {showHeaderActions && (
            <div className="flex flex-wrap items-center gap-2">
              {followAction}
              {isProblemAuthor && onEditRule && (
                <button type="button" className="quiet-button" onClick={onEditRule}>
                  <Pencil size={14} />
                  编辑问题
                </button>
              )}
              {isAuthenticated && (
                <button
                  type="button"
                  className="primary-button"
                  disabled={submittingReview}
                  onClick={onOpenRespond}
                >
                  <Send size={14} />
                  回应此问题
                </button>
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

      {/* ── 自动提交评审中或刚完成的反馈 ── */}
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
          <Trophy size={16} />
          <span>
            {latestResult.isCurrentBest
              ? `恭喜！你的回答已通过校验，成为第 ${latestResult.bestGeneration} 代当前最佳回答。`
              : '你的回答已通过规则校验并收入问题演进记录。'}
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

      {/* ── 置顶：当前最佳回答 ── */}
      <section className="grid gap-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-ink">
          <Trophy size={16} className="text-signal" />
          <span>当前最佳回答</span>
        </div>
        {problem.bestAnswer ? (
          <ProblemAnswerCard
            answer={problem.bestAnswer}
            isBestHighlight
            defaultReasoningOpen
            onOpenNode={onOpenNode}
          />
        ) : (
          <div className="rounded-xl border border-dashed border-line bg-surface/60 px-6 py-8 text-center">
            <p className="text-sm font-medium text-ink">暂无最佳回答</p>
            <p className="mt-1 text-xs text-muted">第 1 条通过问题规则校验的回答将自动成为第 1 代最佳。</p>
          </div>
        )}
      </section>

      {/* ── 回答演进列表 ── */}
      <section className="grid gap-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-ink">全部有效回答演进（{answers.total}）</h2>
        </div>
        {answers.items.length === 0 ? (
          <p className="rounded-xl border border-line bg-surface/60 px-6 py-8 text-center text-sm text-muted">
            尚无有效回答演进记录。
          </p>
        ) : (
          <div className="grid gap-3">
            {answers.items.map((answer) => (
              <ProblemAnswerCard
                key={answer.uuid}
                answer={answer}
                onOpenNode={onOpenNode}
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

export type ProblemDetailProps = {
  graph?: Graph
  problemUuid: string
  embedded?: boolean
  submitNodeUuid?: string
  actions: ActionNode[]
  users: UserProfile[]
  currentUserUuid: string
  following?: boolean
  throughUpdateUuid?: string
  onSetProblemFollow?: (following: boolean) => boolean | Promise<boolean>
  onOpenNode: (nodeUuid: string, mode?: ActionDocumentMode) => void
  onStartNewActionForProblem: (problemUuid: string, parentUuid?: string) => void
  onEditExpressionForProblem: (problemUuid: string, node: ActionNode) => void
  onConsumeSubmitNode?: () => void
  onRequireLogin?: () => void
}

/** 问题详情容器组件：协调数据读取、规则修改、回应提交与发布表达后的自动 AI 评审。 */
export function ProblemDetail({
  problemUuid,
  embedded = false,
  submitNodeUuid,
  actions,
  currentUserUuid,
  following = false,
  throughUpdateUuid,
  onSetProblemFollow,
  onOpenNode,
  onStartNewActionForProblem,
  onEditExpressionForProblem,
  onConsumeSubmitNode,
  onRequireLogin,
}: ProblemDetailProps) {
  const client = useQueryClient()
  const [page, setPage] = useState(1)
  const [editOpen, setEditOpen] = useState(false)
  const [respondOpen, setRespondOpen] = useState(false)
  const [submitError, setSubmitError] = useState('')
  const [latestResult, setLatestResult] = useState<ProblemAnswerView>()
  const handledAutoSubmitRef = useRef<string>('')
  const handledReadRef = useRef<string>('')

  const problemQuery = useQuery<ProblemView>({
    queryKey: problemKeys.detail(problemUuid),
    queryFn: ({ signal }) => readProblem(problemUuid, signal),
    enabled: Boolean(problemUuid),
  })

  useEffect(() => {
    if (problemQuery.data?.title) setCurrentRouteTitle(problemQuery.data.title)
  }, [problemQuery.data?.title])
  const answersQuery = useQuery<ProblemAnswerPage>({
    queryKey: problemKeys.answers(problemUuid, page),
    queryFn: ({ signal }) => readProblemAnswers(problemUuid, page, 30, signal),
    enabled: Boolean(problemUuid),
  })

  const readMutation = useMutation({
    meta: { skipFirstLevelInvalidate: true },
    mutationFn: (notificationUuid: string) => readProblemNotifications(problemUuid, notificationUuid),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: followingTabKeys.problems(currentUserUuid) })
      void client.invalidateQueries({ queryKey: ['notifications', 'unread'] })
    },
  })
  const readUpdates = readMutation.mutate
  const detailReady = problemQuery.data?.uuid === problemUuid && answersQuery.isSuccess
  useEffect(() => {
    if (!currentUserUuid || !detailReady || !throughUpdateUuid || handledReadRef.current === throughUpdateUuid) return
    handledReadRef.current = throughUpdateUuid
    readUpdates(throughUpdateUuid)
  }, [currentUserUuid, detailReady, readUpdates, throughUpdateUuid])

  const refreshProblem = (graphUuid?: string) => {
    void client.invalidateQueries({ queryKey: problemKeys.detail(problemUuid) })
    void client.invalidateQueries({ queryKey: ['problems', 'answers', problemUuid] })
    if (graphUuid) {
      void client.invalidateQueries({ queryKey: ['problems', 'list', graphUuid] })
    }
  }

  const updateMutation = useMutation({
    mutationFn: (values: ProblemFormValues) => {
      const current = problemQuery.data
      if (!current) throw new Error('问题不存在')
      return updateProblem({
        problemUuid: current.uuid,
        expectedVersion: current.version,
        ...values,
      })
    },
    onSuccess(updated) {
      setEditOpen(false)
      client.setQueryData(problemKeys.detail(updated.uuid), updated)
      refreshProblem(updated.graphUuid)
    },
  })

  const submitMutation = useMutation({
    mutationFn: (nodeUuid: string) => submitProblemAnswer({ problemUuid, nodeUuid }),
    onSuccess(result) {
      setSubmitError('')
      setLatestResult(result)
      setRespondOpen(false)
      refreshProblem(result.graphUuid)
      onConsumeSubmitNode?.()
    },
    onError(cause) {
      setSubmitError(cause instanceof Error ? cause.message : 'AI 评审提交失败，请重试')
    },
  })

  const triggerSubmitRef = useRef(submitMutation.mutate)
  useEffect(() => {
    triggerSubmitRef.current = submitMutation.mutate
  }, [submitMutation.mutate])

  useEffect(() => {
    if (!currentUserUuid || !problemUuid || !submitNodeUuid) return
    const key = `${problemUuid}:${submitNodeUuid}`
    if (handledAutoSubmitRef.current === key) return
    handledAutoSubmitRef.current = key
    triggerSubmitRef.current(submitNodeUuid)
  }, [currentUserUuid, problemUuid, submitNodeUuid])

  if (problemQuery.isLoading || answersQuery.isLoading) {
    return (
      <div className={embedded ? 'pt-2' : 'mx-auto max-w-[860px] pt-6'}>
        <ListSkeleton rows={embedded ? 4 : 5} />
      </div>
    )
  }

  if (problemQuery.isError || !problemQuery.data) {
    return (
      <div className="empty-state">
        <p>{problemQuery.error instanceof Error ? problemQuery.error.message : '问题不存在或已删除'}</p>
      </div>
    )
  }

  const problem = problemQuery.data
  const answers = answersQuery.data ?? { items: [], total: 0, page: 1, pageSize: 30, hasMore: false }

  return (
    <>
      <ProblemDetailContent
        problem={problem}
        answers={answers}
        actions={actions}
        currentUserUuid={currentUserUuid}
        embedded={embedded}
        submittingReview={submitMutation.isPending}
        submitError={submitError}
        latestResult={latestResult}
        onEditRule={() => setEditOpen(true)}
        followAction={currentUserUuid && onSetProblemFollow ? (
          <FollowButton kind="problem" name={problem.title} following={following} onChange={onSetProblemFollow} />
        ) : undefined}
        onOpenRespond={() => {
          if (!currentUserUuid) {
            onRequireLogin?.()
            return
          }
          setRespondOpen(true)
        }}
        onOpenNode={onOpenNode}
        onEditExpressionForProblem={(node) => onEditExpressionForProblem(problem.uuid, node)}
        onRetrySubmit={submitNodeUuid ? () => submitMutation.mutate(submitNodeUuid) : undefined}
        onPageChange={setPage}
      />

      {editOpen && (
        <CreateProblemDialog
          problem={problem}
          onClose={() => setEditOpen(false)}
          onSubmit={async (values) => {
            await updateMutation.mutateAsync(values)
          }}
        />
      )}

      {respondOpen && (
        <RespondProblemDialog
          problem={problem}
          actions={actions}
          currentUserUuid={currentUserUuid}
          submitting={submitMutation.isPending}
          onClose={() => setRespondOpen(false)}
          onStartNewAction={(parentUuid) => {
            setRespondOpen(false)
            onStartNewActionForProblem(problem.uuid, parentUuid)
          }}
          onSubmitExistingNode={async (nodeUuid) => {
            await submitMutation.mutateAsync(nodeUuid)
          }}
        />
      )}
    </>
  )
}
