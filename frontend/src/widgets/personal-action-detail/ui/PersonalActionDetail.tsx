import { Lightbulb, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { GraphContextLink } from '../../../entities/graph/ui/GraphContextLink'
import {
  deletePersonalAction,
  personalActionKeys,
  readPersonalAction,
  updatePersonalAction,
} from '../../../entities/personal-action/api/personal-actions'
import type { PersonalActionImageInput } from '../../../entities/personal-action/model/types'
import { ProfilePreview } from '../../../entities/profile/ui/ProfilePreview'
import { formatFullPublicationTime, formatPublicationTime } from '../../../shared/lib/date'
import { Avatar } from '../../../shared/ui/Avatar'
import { Dialog } from '../../../shared/ui/dialog/Dialog'
import { ListSkeleton } from '../../../shared/ui/ListSkeleton'
import { MarkdownContent } from '../../../shared/ui/MarkdownContent'
import { useToast } from '../../../shared/ui/toast/useToast'
import { ExpressionDetailModal } from '../../expression-detail/ui/ExpressionDetailModal'
import { PersonalActionMarkdownBox } from './PersonalActionMarkdownBox'

type Props = {
  actionUuid: string
  currentUserUuid: string
  onBack: () => void
  onOpenGraph: (graphUuid: string) => void
}

/** 独立整页的个人行动详情：本人视角内置默认预览、可切换编辑与上传图片的 Markdown 框；非本人为纯净只读页。 */
export function PersonalActionDetail({ actionUuid, currentUserUuid, onBack, onOpenGraph }: Props) {
  const queryClient = useQueryClient()
  const { showToast } = useToast()
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false)
  const [readingExprUuid, setReadingExprUuid] = useState<string | null>(null)
  const [draftTitleState, setDraftTitleState] = useState<{ versionKey: string; value: string } | null>(null)

  const detail = useQuery({
    queryKey: personalActionKeys.detail(actionUuid),
    queryFn: ({ signal }) => readPersonalAction(actionUuid, signal),
    enabled: Boolean(actionUuid),
  })

  const saveMutation = useMutation({
    mutationFn: (payload: { title: string; markdown: string; images: PersonalActionImageInput[]; version: number }) =>
      updatePersonalAction({
        actionUuid,
        title: payload.title,
        markdown: payload.markdown,
        images: payload.images,
        version: payload.version,
      }),
    onSuccess: (updated) => {
      queryClient.setQueryData(personalActionKeys.detail(actionUuid), (prev: typeof detail.data) => (
        prev ? { ...prev, ...updated, linkedExpressions: prev.linkedExpressions } : updated
      ))
      void queryClient.invalidateQueries({ queryKey: personalActionKeys.all })
      void queryClient.invalidateQueries({ queryKey: ['profiles'] })
      setDraftTitleState(null)
      showToast({ message: '行动已保存' })
    },
    onError: (err) => {
      showToast({ message: err instanceof Error ? err.message : '保存失败，请重试', kind: 'error' })
    },
  })

  const deleteMutation = useMutation({
    mutationFn: () => deletePersonalAction(actionUuid),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: personalActionKeys.all })
      void queryClient.invalidateQueries({ queryKey: ['profiles'] })
      setConfirmDeleteOpen(false)
      showToast({ message: '已删除行动（不影响已发布观点）' })
      onBack()
    },
    onError: (err) => {
      showToast({ message: err instanceof Error ? err.message : '删除失败', kind: 'error' })
    },
  })

  if (detail.isLoading) {
    return (
      <section className="max-w-[780px] pt-6 pb-16">
        <ListSkeleton rows={4} />
      </section>
    )
  }

  if (detail.isError || !detail.data) {
    return (
      <section className="max-w-[780px] pt-6 pb-16">
        <div className="empty-state">
          <p>{detail.error instanceof Error ? detail.error.message : '行动记录不存在或已删除'}</p>
          <button type="button" className="quiet-button" onClick={onBack}>返回上一页</button>
        </div>
      </section>
    )
  }

  const action = detail.data
  const versionKey = `${action.uuid}:${action.version}`
  const isOwner = Boolean(currentUserUuid && currentUserUuid === action.authorUuid)
  const displayTitle = draftTitleState?.versionKey === versionKey ? draftTitleState.value : action.title
  const authorName = action.author?.name ?? action.authorUuid
  const authorProfile = action.author
    ? { uuid: action.author.uuid, name: action.author.name, avatar: action.author.avatar, email: '', bio: '', gender: 'unknown' as const, activeDays: 0 }
    : undefined
  const linked = action.linkedExpressions ?? []
  const updatedDiffers = action.updatedAt && action.updatedAt !== action.createdAt

  return (
    <article className="max-w-[780px] pt-6 pb-16">
      <header className="border-b border-line/70 pb-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <h1 className="min-w-0 flex-1 text-2xl font-semibold leading-[1.45] tracking-[-.025em] wrap-break-word text-ink">
            {displayTitle.trim() || '无标题行动'}
          </h1>
          {isOwner && (
            <button
              type="button"
              className="quiet-button shrink-0 text-xs text-coral hover:border-coral/40 hover:bg-coral/8 hover:text-coral"
              disabled={deleteMutation.isPending}
              onClick={() => setConfirmDeleteOpen(true)}
            >
              <Trash2 size={13} />
              删除
            </button>
          )}
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 text-xs leading-5 text-muted">
          <ProfilePreview
            profile={authorProfile}
            userUuid={action.authorUuid}
            className="inline-flex items-center gap-2 rounded-sm text-ink transition-colors hover:text-signal focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal"
          >
            <Avatar profile={authorProfile} label={authorName.slice(0, 1)} size="compact" shape="circle" />
            <span className="text-sm font-medium">{authorName}</span>
          </ProfilePreview>
          <time dateTime={action.createdAt} title={formatFullPublicationTime(action.createdAt)}>
            记录于 {formatPublicationTime(action.createdAt)}
          </time>
          {updatedDiffers && (
            <time dateTime={action.updatedAt} title={`最后编辑于 ${formatFullPublicationTime(action.updatedAt)}`}>
              · 更新于 {formatPublicationTime(action.updatedAt)}
            </time>
          )}
          <span className="ml-auto inline-flex items-center gap-1 tabular-nums" title={`被 ${action.expressionCount} 条观点用作依据`}>
            <Lightbulb size={12} />
            支撑 {action.expressionCount} 条观点
          </span>
        </div>
      </header>

      {isOwner ? (
        <PersonalActionMarkdownBox
          key={versionKey}
          title={displayTitle}
          initialTitle={action.title}
          initialMarkdown={action.markdown}
          initialImages={action.images}
          saving={saveMutation.isPending}
          onTitleChange={(value) => setDraftTitleState({ versionKey, value })}
          onSave={async (payload) => {
            await saveMutation.mutateAsync({ ...payload, version: action.version })
          }}
        />
      ) : (
        <section className="mt-6 text-[15px] leading-[1.85] text-ink">
          <MarkdownContent markdown={action.markdown} images={action.images} />
        </section>
      )}

      <section className="mt-10 border-t border-line/70 pt-6">
        <h2 className="text-xs font-semibold tracking-wide text-muted">
          以此行动为依据的观点（{linked.length}）
        </h2>
        {linked.length > 0 ? (
          <ul className="mt-3 divide-y divide-line/60">
            {linked.map((expr) => (
              <li key={expr.uuid} className="py-3.5 first:pt-2">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setReadingExprUuid(expr.uuid)}
                    className="min-w-0 flex-1 cursor-pointer border-0 bg-transparent p-0 text-left text-sm font-medium leading-6 text-ink transition-colors hover:text-signal focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal"
                  >
                    {expr.title || '无标题观点'}
                  </button>
                  <time className="shrink-0 text-xs text-muted" dateTime={expr.createdAt} title={formatFullPublicationTime(expr.createdAt)}>
                    {formatPublicationTime(expr.createdAt)}
                  </time>
                </div>
                <div className="mt-1.5">
                  <GraphContextLink id={expr.graphUuid} title={expr.graphTitle} onOpen={onOpenGraph} />
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-sm text-muted">暂未被任何公开观点引用为依据。</p>
        )}
      </section>

      {confirmDeleteOpen && (
        <Dialog
          open={confirmDeleteOpen}
          onOpenChange={setConfirmDeleteOpen}
          eyebrow="删除个人行动"
          title="确认删除这条行动记录？"
          description="删除后将从你的个人行动库移除；已经基于此行动发布的公开观点不受影响。"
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
              onClick={() => deleteMutation.mutate()}
            >
              {deleteMutation.isPending ? '删除中…' : '确认删除'}
            </button>
          </div>
        </Dialog>
      )}

      {readingExprUuid && (
        <ExpressionDetailModal
          expressionUuid={readingExprUuid}
          currentUserUuid={currentUserUuid}
          onClose={() => setReadingExprUuid(null)}
          onOpenExpression={(uuid) => setReadingExprUuid(uuid)}
          onOpenGraph={onOpenGraph}
        />
      )}
    </article>
  )
}
