import { Pencil, Tag, Trash2 } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  deleteExpression,
  expressionKeys,
  readExpressionDetail,
} from '../../../entities/expression/api/expressions'
import { buildExpressionCitationRefs } from '../../../entities/expression/lib/citation-refs'
import type { ExpressionDetailView } from '../../../entities/expression/model/types'
import { ExpressionProblemSection } from '../../../entities/expression/ui/ExpressionMetaBlocks'
import { GraphContextLink } from '../../../entities/graph/ui/GraphContextLink'
import { ProfilePreview } from '../../../entities/profile/ui/ProfilePreview'
import { formatFullPublicationTime, formatPublicationTime } from '../../../shared/lib/date'
import { setCurrentRouteTitle } from '../../../shared/lib/navigation'
import { useCitationJump } from '../../../shared/lib/useCitationJump'
import { Avatar } from '../../../shared/ui/Avatar'
import { Dialog } from '../../../shared/ui/dialog/Dialog'
import { EmptyState } from '../../../shared/ui/empty-state/EmptyState'
import { ListSkeleton } from '../../../shared/ui/ListSkeleton'
import { MarkdownContent } from '../../../shared/ui/MarkdownContent'
import { Tooltip } from '../../../shared/ui/tooltip/Tooltip'
import { useToast } from '../../../shared/ui/toast/useToast'
import { CopyExpressionMarkdownButton } from './CopyExpressionMarkdownButton'
import { ExpressionTagPopover } from './ExpressionTagPopover'
import { ExpressionTracePanel } from './ExpressionTraceSection'

type Props = {
  expressionUuid: string
  currentUserUuid: string
  showTitle?: boolean
  onAfterDelete?: () => void
  onOpenExpression: (expressionUuid: string) => void
  onOpenProblem?: (problemUuid: string) => void
  onOpenGraph?: (graphUuid: string) => void
  onRevise?: (detail: ExpressionDetailView) => void
  onNavigateAway?: () => void
}

/** 观点详情主体：顶部展示标题与作者元信息，下方依次呈现正文、回应问题与规则核验、行动依据与引用。 */
export function ExpressionDetailBody({
  expressionUuid,
  currentUserUuid,
  showTitle = false,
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
  const { highlightedCode, handleCitationClick } = useCitationJump()

  const detail = useQuery({
    queryKey: expressionKeys.detail(expressionUuid),
    queryFn: ({ signal }) => readExpressionDetail(expressionUuid, signal),
    enabled: Boolean(expressionUuid),
  })

  const refPrefix = `expr-ref-${expressionUuid}`
  const detailEvidence = detail.data?.evidenceActions
  const detailCitations = detail.data?.citations
  const citationRefs = useMemo(
    () => buildExpressionCitationRefs(detailEvidence ?? [], detailCitations ?? [], refPrefix),
    [detailEvidence, detailCitations, refPrefix],
  )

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
  const problemReviewSummary = data.problem?.reviewSummary?.trim() ?? ''

  return (
    <article className="grid gap-5 pb-4">
      <header className="grid gap-3.5 border-b border-line/70 pb-4">
        {showTitle && (
          <h1 className="text-[22px] font-semibold leading-[1.45] tracking-[-.02em] wrap-break-word text-ink">
            {data.title || '无标题观点'}
          </h1>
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
            {data.code && (
              <Tooltip content="点击复制观点编号，发给 AI 可精准定位" side="bottom">
                <button
                  type="button"
                  data-expression-code={data.code}
                  onClick={() => {
                    void navigator.clipboard?.writeText(data.code!).then(() => {
                      showToast({ message: `已复制编号 ${data.code}` })
                    }).catch(() => undefined)
                  }}
                  className="cursor-pointer rounded border border-line/80 bg-soft/70 px-1.5 py-0 font-mono text-[11px] leading-4 text-muted transition-colors hover:border-signal/40 hover:text-signal"
                >
                  {data.code}
                </button>
              </Tooltip>
            )}
            {data.model && (
              <span data-expression-model>生成模型：{data.model}</span>
            )}
            {onOpenGraph && (
              <GraphContextLink id={data.graphUuid} title={data.graphTitle} onOpen={(gid) => { onNavigateAway?.(); onOpenGraph(gid) }} />
            )}
          </div>

          <div className="flex shrink-0 items-center gap-0.5">
            {Boolean(currentUserUuid) && (
              <ExpressionTagPopover
                expressionUuid={data.uuid}
                graphUuid={data.graphUuid}
                tags={data.myTags ?? []}
              />
            )}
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

        {Boolean(currentUserUuid) && (data.myTags?.length ?? 0) > 0 && (
          <div className="flex flex-wrap items-center gap-1.5" data-expression-my-tags>
            <Tag size={12} className="shrink-0 text-signal/80" />
            {data.myTags!.map((tag) => (
              <span
                key={tag}
                className="inline-flex items-center rounded-full border border-signal/25 bg-signal-soft/55 px-2 py-0.5 text-[11px] leading-4 text-signal"
              >
                #{tag}
              </span>
            ))}
          </div>
        )}
      </header>

      <div className="grid gap-6">
        <section className="min-w-0 text-[15px] leading-[1.85] text-ink">
          <MarkdownContent
            markdown={data.markdown}
            citationRefs={citationRefs}
            onCitationClick={handleCitationClick}
          />
        </section>

        {data.problem && (
          <ExpressionProblemSection
            graphUuid={data.graphUuid}
            problemUuid={data.problem.uuid}
            title={data.problem.title}
            reviewSummary={problemReviewSummary}
            onOpenProblem={onOpenProblem}
            onNavigateAway={onNavigateAway}
          />
        )}

        {traceCount > 0 && (
          <div className={data.problem ? '' : 'border-t border-line/70 pt-6'}>
            <ExpressionTracePanel
              detail={data}
              refPrefix={refPrefix}
              highlightedRefCode={highlightedCode}
              onOpenExpression={onOpenExpression}
              onNavigateAway={onNavigateAway}
            />
          </div>
        )}
      </div>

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
