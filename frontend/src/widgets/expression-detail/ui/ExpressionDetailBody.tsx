import { ArrowUpRight, ChevronDown, ChevronUp, Pencil, Sparkles, Target, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  deleteExpression,
  expressionKeys,
  readExpressionDetail,
} from '../../../entities/expression/api/expressions'
import type { ExpressionDetailView } from '../../../entities/expression/model/types'
import { GraphContextLink } from '../../../entities/graph/ui/GraphContextLink'
import { normalizeProblemKind } from '../../../entities/problem/model/types'
import { ProfilePreview } from '../../../entities/profile/ui/ProfilePreview'
import { formatFullPublicationTime, formatPublicationTime } from '../../../shared/lib/date'
import { setCurrentRouteTitle } from '../../../shared/lib/navigation'
import { Avatar } from '../../../shared/ui/Avatar'
import { Dialog } from '../../../shared/ui/dialog/Dialog'
import { EmptyState } from '../../../shared/ui/empty-state/EmptyState'
import { ListSkeleton } from '../../../shared/ui/ListSkeleton'
import { MarkdownContent } from '../../../shared/ui/MarkdownContent'
import { TabsContent, TabsList, TabsRoot, TabsTrigger } from '../../../shared/ui/tabs/Tabs'
import { Tooltip } from '../../../shared/ui/tooltip/Tooltip'
import { useToast } from '../../../shared/ui/toast/useToast'
import { CopyExpressionMarkdownButton } from './CopyExpressionMarkdownButton'
import { ExpressionConversationPanel, ExpressionTracePanel } from './ExpressionTraceSection'

export type ExpressionDetailTab = 'content' | 'trace' | 'conversation'

type Props = {
  expressionUuid: string
  currentUserUuid: string
  showTitle?: boolean
  initialTab?: ExpressionDetailTab
  onAfterDelete?: () => void
  onOpenExpression: (expressionUuid: string) => void
  onOpenProblem?: (problemUuid: string) => void
  onOpenGraph?: (graphUuid: string) => void
  onRevise?: (detail: ExpressionDetailView) => void
  onNavigateAway?: () => void
}

/** 观点详情主体：顶部固定标题、回应问题语境条与作者元信息，下方按需提供「正文 / 依据与引用 / AI 对话」三 Tab。 */
export function ExpressionDetailBody({
  expressionUuid,
  currentUserUuid,
  showTitle = false,
  initialTab = 'content',
  onAfterDelete,
  onOpenExpression,
  onOpenProblem,
  onOpenGraph,
  onRevise,
  onNavigateAway,
}: Props) {
  const queryClient = useQueryClient()
  const { showToast } = useToast()
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false)
  const [activeTab, setActiveTab] = useState<ExpressionDetailTab>(initialTab)
  const [problemReasoningOpen, setProblemReasoningOpen] = useState(false)

  const detail = useQuery({
    queryKey: expressionKeys.detail(expressionUuid),
    queryFn: ({ signal }) => readExpressionDetail(expressionUuid, signal),
    enabled: Boolean(expressionUuid),
  })

  useEffect(() => {
    if (detail.data?.title) setCurrentRouteTitle(detail.data.title)
  }, [detail.data?.title])

  const deleteMutation = useMutation({
    mutationFn: (uuid: string) => deleteExpression(uuid),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: expressionKeys.all })
      void queryClient.invalidateQueries({ queryKey: ['profiles'] })
      setConfirmDeleteOpen(false)
      showToast({ message: '观点已删除' })
      onAfterDelete?.()
    },
    onError: (err) => {
      showToast({ message: err instanceof Error ? err.message : '删除失败', kind: 'error' })
    },
  })

  if (detail.isLoading) {
    return (
      <div className="pt-2"><ListSkeleton rows={4} /></div>
    )
  }

  const data = detail.data
  if (detail.isError || !data) {
    return (
      <EmptyState
        compact
        title="无法加载观点详情"
        description={detail.error instanceof Error ? detail.error.message : '请检查网络后重试'}
        action={(
          <button type="button" className="quiet-button mt-1 text-xs" onClick={() => { void detail.refetch() }}>
            重新加载
          </button>
        )}
      />
    )
  }

  const isAuthor = Boolean(currentUserUuid && data.authorUuid === currentUserUuid)
  const authorName = data.author?.name ?? data.authorUuid
  const profileHint = data.author ? {
    uuid: data.author.uuid,
    name: data.author.name,
    email: '',
    gender: 'unknown' as const,
    bio: '',
    avatar: data.author.avatar,
    activeDays: 0,
  } : undefined

  const traceCount = data.evidenceActions.length + data.citations.length + data.citedBy.length
  const conversationCount = data.messages.length
  const hasExtraTabs = traceCount > 0 || conversationCount > 0
  const resolvedTab: ExpressionDetailTab =
    activeTab === 'trace' && traceCount > 0
      ? 'trace'
      : activeTab === 'conversation' && conversationCount > 0
        ? 'conversation'
        : 'content'

  const problemIsDiscuss = normalizeProblemKind(data.problem?.kind) === 'discuss'
  const problemReviewSummary = data.problem?.reviewSummary?.trim() ?? ''
  const problemReviewReasoning = data.problem?.reviewReasoningMarkdown?.trim() ?? ''
  const hasDistinctProblemReasoning = !problemIsDiscuss && Boolean(problemReviewReasoning && problemReviewReasoning !== problemReviewSummary)
  const showProblemReview = Boolean(data.problem && (problemReviewSummary || (!problemIsDiscuss && problemReviewReasoning)))
  const problemReviewLabel = problemIsDiscuss ? '规则核验' : '评优依据'

  const contentBody = (
    <div className="grid gap-5">
      <section className="min-w-0 text-[15px] leading-[1.85] text-ink">
        <MarkdownContent markdown={data.markdown} />
      </section>
      {showProblemReview && (
        <section className="border-t border-line/70 pt-4" data-expression-problem-review>
          <div className="flex items-center justify-between gap-3">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-copy">
              <Sparkles size={13} className="shrink-0 text-signal/80" />
              {problemReviewLabel}
            </span>
            {hasDistinctProblemReasoning && (
              <button
                type="button"
                className="inline-flex shrink-0 cursor-pointer items-center gap-0.5 border-0 bg-transparent p-0 text-xs text-muted transition-colors hover:text-signal"
                onClick={() => setProblemReasoningOpen((open) => !open)}
                data-expression-problem-review-toggle
              >
                {problemReasoningOpen ? '收起' : '详情'}
                {problemReasoningOpen ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
              </button>
            )}
          </div>
          <p className="mt-1.5 whitespace-pre-wrap break-words text-xs leading-6 text-copy" data-expression-problem-review-summary>
            {problemReviewSummary || '已通过规则核验'}
          </p>
          {problemReasoningOpen && hasDistinctProblemReasoning && (
            <div className="mt-2.5 rounded-lg bg-paper/80 px-3.5 py-2.5 text-xs" data-expression-problem-review-detail>
              <div className="mb-2 flex items-center justify-between text-[11px] text-muted">
                <span>模型：{data.problem?.reviewModel || '平台评审模型'}</span>
                <span>评审推理链</span>
              </div>
              <MarkdownContent markdown={problemReviewReasoning} showImageCaptions={false} />
            </div>
          )}
        </section>
      )}
    </div>
  )

  return (
    <article className="grid gap-5 pb-4">
      <header className={`grid gap-3.5 ${hasExtraTabs ? '' : 'border-b border-line/70 pb-4'}`}>
        {showTitle && (
          <h1 className="text-[22px] font-semibold leading-[1.45] tracking-[-.02em] wrap-break-word text-ink">
            {data.title || '无标题观点'}
          </h1>
        )}

        {data.problem && (
          onOpenProblem ? (
            <button
              type="button"
              onClick={() => onOpenProblem(data.problem!.uuid)}
              className="group flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg border border-line/75 bg-soft/55 px-3 py-2 text-left text-xs transition hover:border-signal/40 hover:bg-signal-soft/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal"
            >
              <span className="flex min-w-0 items-center gap-1.5">
                <Target size={13} className="shrink-0 text-signal" />
                <span className="shrink-0 text-muted">回应问题 ·</span>
                <span className="min-w-0 truncate font-medium text-ink transition-colors group-hover:text-signal">
                  {data.problem.title}
                </span>
              </span>
              <ArrowUpRight size={13} className="shrink-0 text-muted transition-colors group-hover:text-signal" />
            </button>
          ) : (
            <a
              href={`#graph?${new URLSearchParams({ graphUuid: data.graphUuid, problemUuid: data.problem.uuid }).toString()}`}
              onClick={onNavigateAway}
              className="group flex w-full items-center justify-between gap-2 rounded-lg border border-line/75 bg-soft/55 px-3 py-2 text-left text-xs transition hover:border-signal/40 hover:bg-signal-soft/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal"
            >
              <span className="flex min-w-0 items-center gap-1.5">
                <Target size={13} className="shrink-0 text-signal" />
                <span className="shrink-0 text-muted">回应问题 ·</span>
                <span className="min-w-0 truncate font-medium text-ink transition-colors group-hover:text-signal">
                  {data.problem.title}
                </span>
              </span>
              <ArrowUpRight size={13} className="shrink-0 text-muted transition-colors group-hover:text-signal" />
            </a>
          )
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 text-xs leading-5 text-muted">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <ProfilePreview
              profile={profileHint}
              userUuid={data.authorUuid}
              className="inline-flex items-center gap-2 rounded-sm text-ink transition-colors hover:text-signal focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal"
            >
              <Avatar profile={profileHint} label={authorName.slice(0, 1)} size="compact" shape="circle" />
              <span className="text-sm font-medium">{authorName}</span>
            </ProfilePreview>
            <time className="tabular-nums" dateTime={data.createdAt} title={formatFullPublicationTime(data.createdAt)}>
              发布于 {formatPublicationTime(data.createdAt)}
            </time>
            {onOpenGraph && (
              <GraphContextLink id={data.graphUuid} title={data.graphTitle} onOpen={(gid) => { onNavigateAway?.(); onOpenGraph(gid) }} />
            )}
          </div>

          <div className="flex shrink-0 items-center gap-0.5">
            <CopyExpressionMarkdownButton detail={data} />
            {isAuthor && onRevise && (
              <Tooltip content="编辑观点" side="bottom">
                <button
                  type="button"
                  title="编辑观点"
                  onClick={() => onRevise(data)}
                  className="inline-flex size-7 cursor-pointer items-center justify-center rounded-md border-0 bg-transparent p-0 text-muted transition-colors hover:bg-soft hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal"
                >
                  <Pencil size={14} />
                </button>
              </Tooltip>
            )}
            {isAuthor && (
              <Tooltip content="删除观点" side="bottom">
                <button
                  type="button"
                  title="删除观点"
                  disabled={deleteMutation.isPending}
                  onClick={() => setConfirmDeleteOpen(true)}
                  className="inline-flex size-7 cursor-pointer items-center justify-center rounded-md border-0 bg-transparent p-0 text-muted transition-colors hover:bg-coral/8 hover:text-coral focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal"
                >
                  <Trash2 size={14} />
                </button>
              </Tooltip>
            )}
          </div>
        </div>
      </header>

      {hasExtraTabs ? (
        <TabsRoot
          value={resolvedTab}
          onValueChange={(next) => setActiveTab(next as ExpressionDetailTab)}
          className="grid gap-5"
        >
          <TabsList flush compact>
            <TabsTrigger value="content" compact>正文</TabsTrigger>
            {traceCount > 0 && (
              <TabsTrigger value="trace" compact>
                <span className="inline-flex items-center gap-1.5">
                  关联
                  <span className="text-[11px] font-normal tabular-nums opacity-75">{traceCount}</span>
                </span>
              </TabsTrigger>
            )}
            {conversationCount > 0 && (
              <TabsTrigger value="conversation" compact>
                <span className="inline-flex items-center gap-1.5">
                  AI 对话
                  <span className="text-[11px] font-normal tabular-nums opacity-75">{conversationCount}</span>
                </span>
              </TabsTrigger>
            )}
          </TabsList>

          <TabsContent value="content">
            {contentBody}
          </TabsContent>

          {traceCount > 0 && (
            <TabsContent value="trace">
              <ExpressionTracePanel
                detail={data}
                onOpenExpression={onOpenExpression}
                onNavigateAway={onNavigateAway}
              />
            </TabsContent>
          )}

          {conversationCount > 0 && (
            <TabsContent value="conversation">
              <ExpressionConversationPanel detail={data} />
            </TabsContent>
          )}
        </TabsRoot>
      ) : (
        contentBody
      )}

      {confirmDeleteOpen && (
        <Dialog
          open={confirmDeleteOpen}
          onOpenChange={setConfirmDeleteOpen}
          eyebrow="删除观点"
          title="确认删除这条观点？"
          description="删除后该观点及其在引文图中的节点将被移除，此操作无法撤销。"
          className="w-[min(100%-32px,420px)]"
        >
          <div className="mt-5 flex justify-end gap-2">
            <button
              type="button"
              className="quiet-button"
              disabled={deleteMutation.isPending}
              onClick={() => setConfirmDeleteOpen(false)}
            >
              取消
            </button>
            <button
              type="button"
              className="primary-button bg-coral hover:bg-coral/90"
              disabled={deleteMutation.isPending}
              onClick={() => deleteMutation.mutate(data.uuid)}
            >
              {deleteMutation.isPending ? '删除中…' : '确认删除'}
            </button>
          </div>
        </Dialog>
      )}
    </article>
  )
}
