import { FileText, Pencil, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  deletePersonalAction,
  personalActionKeys,
  readPersonalAction,
} from '../../../entities/personal-action/api/personal-actions'
import type { PersonalActionView } from '../../../entities/personal-action/model/types'
import { PersonalActionEditorDialog } from '../../../features/personal-action/ui/PersonalActionEditorDialog'
import { formatFullPublicationTime, formatPublicationTime } from '../../../shared/lib/date'
import { getMarkdownSummary } from '../../../shared/lib/markdownSummary'
import { getSearchExcerpt } from '../../../shared/lib/search'
import { observeListEnd } from '../../../shared/lib/useInfiniteList'
import { Dialog } from '../../../shared/ui/dialog/Dialog'
import { EmptyState } from '../../../shared/ui/empty-state/EmptyState'
import { HighlightedText } from '../../../shared/ui/HighlightedText'
import { ListEnd } from '../../../shared/ui/ListEnd'
import { MarkdownContent } from '../../../shared/ui/MarkdownContent'
import { RecordThumbnails } from '../../../shared/ui/RecordThumbnails'
import { useToast } from '../../../shared/ui/toast/useToast'

type Props = {
  items: PersonalActionView[]
  self?: boolean
  searchQuery?: string
  active?: boolean
  hasMore?: boolean
  loadingMore?: boolean
  onLoadMore?: () => void
  onOpenExpression?: (graphUuid: string, expressionUuid: string) => void
}

/** 个人行动库公开列表：展示作者记录的真实行动，本人可直接编辑或删除，删除不影响已发布的表达。 */
export function PersonalActionList({
  items,
  self = false,
  searchQuery,
  active = true,
  hasMore = false,
  loadingMore = false,
  onLoadMore,
  onOpenExpression,
}: Props) {
  const queryClient = useQueryClient()
  const { showToast } = useToast()
  const [selectedUuid, setSelectedUuid] = useState<string | null>(null)
  const [editing, setEditing] = useState<PersonalActionView | null>(null)
  const endRef = useRef<HTMLParagraphElement>(null)

  useEffect(() => observeListEnd(
    endRef.current,
    active && Boolean(onLoadMore) && hasMore && !loadingMore,
    () => { onLoadMore?.() },
  ), [active, hasMore, loadingMore, onLoadMore])

  const detail = useQuery({
    queryKey: personalActionKeys.detail(selectedUuid ?? ''),
    queryFn: ({ signal }) => readPersonalAction(selectedUuid!, signal),
    enabled: Boolean(selectedUuid),
  })

  const deleteMutation = useMutation({
    mutationFn: (actionUuid: string) => deletePersonalAction(actionUuid),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: personalActionKeys.all })
      void queryClient.invalidateQueries({ queryKey: ['profiles'] })
      setSelectedUuid(null)
      showToast({ message: '已删除行动（不影响已发布表达）' })
    },
    onError: (err) => {
      showToast({ message: err instanceof Error ? err.message : '删除失败', kind: 'error' })
    },
  })

  if (!items.length) {
    return searchQuery?.trim() ? (
      <EmptyState compact title="没有找到匹配的行动" description="换个关键词试试" />
    ) : (
      <EmptyState title={self ? '你的行动库还没有记录' : '还没有公开的行动记录'} description={self ? '点击上方「记录行动」沉淀真实做过的事，写表达时可随时复用为依据。' : undefined} />
    )
  }

  return (
    <div className="min-w-0">
      <section className="divide-y divide-line/60">
        {items.map((action) => {
          const summary = getMarkdownSummary(action.markdown)
          const excerpt = searchQuery ? getSearchExcerpt(summary, searchQuery) : summary
          return (
            <article key={action.uuid} className="group relative isolate min-w-0 py-5" data-personal-action-id={action.uuid}>
              <button
                type="button"
                title="查看行动详情"
                onClick={() => setSelectedUuid(action.uuid)}
                className="absolute inset-x-0 inset-y-1 z-0 w-full cursor-pointer rounded-lg border-0 bg-transparent p-0 text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-signal"
              />
              <div className="pointer-events-none relative">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs leading-5 text-muted">
                  <time className="pointer-events-auto relative z-10 cursor-text" dateTime={action.createdAt} title={formatFullPublicationTime(action.createdAt)}>
                    {formatPublicationTime(action.createdAt)}
                  </time>
                  <div className="pointer-events-auto relative z-10 flex items-center gap-2">
                    <span className="inline-flex items-center gap-1 tabular-nums" title={`被 ${action.expressionCount} 篇表达用作依据`}>
                      <FileText size={12} />
                      支撑 {action.expressionCount} 篇表达
                    </span>
                    {self && (
                      <>
                        <button
                          type="button"
                          title="编辑行动"
                          onClick={() => setEditing(action)}
                          className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-xs text-muted transition hover:bg-soft hover:text-ink"
                        >
                          <Pencil size={12} />
                          编辑
                        </button>
                        <button
                          type="button"
                          title="删除行动"
                          disabled={deleteMutation.isPending}
                          onClick={() => {
                            if (window.confirm('确认删除这条行动记录？删除后不会影响已发布的表达。')) {
                              deleteMutation.mutate(action.uuid)
                            }
                          }}
                          className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-xs text-muted transition hover:bg-soft hover:text-coral"
                        >
                          <Trash2 size={12} />
                          删除
                        </button>
                      </>
                    )}
                  </div>
                </div>
                {action.title && (
                  <h3 className="mt-2 truncate text-base font-semibold leading-6 text-ink transition-colors group-hover:text-signal">
                    <HighlightedText text={action.title} query={searchQuery} />
                  </h3>
                )}
                <p className={`${action.title ? 'mt-1.5' : 'mt-2'} line-clamp-3 text-sm leading-[1.8] text-copy`}>
                  <HighlightedText text={excerpt} query={searchQuery} />
                </p>
                <RecordThumbnails images={action.images} />
              </div>
            </article>
          )
        })}
      </section>
      {onLoadMore && <ListEnd ref={endRef} hasMore={hasMore} className="py-7" />}

      <Dialog
        open={Boolean(selectedUuid)}
        onOpenChange={(next) => { if (!next) setSelectedUuid(null) }}
        eyebrow="个人行动记录"
        title={detail.data?.title || '行动详情'}
        description="查看行动正文与引用该行动作为依据的表达。"
        className="max-h-[85dvh] w-[min(100%-32px,680px)] overflow-y-auto"
      >
        {detail.data ? (
          <div className="mt-4 grid gap-5">
            <div className="text-xs text-muted">
              记录于 {formatFullPublicationTime(detail.data.createdAt)}
            </div>
            <div className="text-sm leading-7 text-ink">
              <MarkdownContent markdown={detail.data.markdown} />
            </div>
            {Boolean(detail.data.linkedExpressions?.length) && (
              <div className="border-t border-line pt-4">
                <h4 className="text-xs font-semibold uppercase tracking-wide text-muted">
                  以此行动为依据的表达（{detail.data.linkedExpressions?.length ?? 0}）
                </h4>
                <ul className="mt-2.5 grid gap-2">
                  {detail.data.linkedExpressions?.map((expr) => (
                    <li key={expr.uuid}>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedUuid(null)
                          onOpenExpression?.(expr.graphUuid, expr.uuid)
                        }}
                        className="flex w-full items-center justify-between gap-3 rounded-lg border border-line/70 bg-paper px-3 py-2 text-left text-sm transition hover:border-signal/40 hover:text-signal"
                      >
                        <span className="truncate font-medium">{expr.title || '无标题表达'}</span>
                        <span className="shrink-0 text-xs text-muted">{expr.graphTitle}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        ) : (
          <p className="mt-4 text-sm text-muted">加载中…</p>
        )}
      </Dialog>

      <PersonalActionEditorDialog
        open={Boolean(editing)}
        editing={editing}
        onOpenChange={(next) => { if (!next) setEditing(null) }}
      />
    </div>
  )
}
