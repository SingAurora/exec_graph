import { ArrowUpRight, Lightbulb, Pencil, Sparkles, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { GraphContextLink } from '../../../entities/graph/ui/GraphContextLink'
import {
  deletePersonalAction,
  personalActionKeys,
  readPersonalAction,
} from '../../../entities/personal-action/api/personal-actions'
import { ProfilePreview } from '../../../entities/profile/ui/ProfilePreview'
import { SkillDetailDialog } from '../../../entities/skill/ui/SkillDetailDialog'
import { formatFullPublicationTime, formatPublicationTime } from '../../../shared/lib/date'
import { setCurrentRouteTitle } from '../../../shared/lib/navigation'
import { Avatar } from '../../../shared/ui/Avatar'
import { Dialog } from '../../../shared/ui/dialog/Dialog'
import { ListSkeleton } from '../../../shared/ui/ListSkeleton'
import { MarkdownContent } from '../../../shared/ui/MarkdownContent'
import { useToast } from '../../../shared/ui/toast/useToast'

type Props = {
  actionUuid: string
  currentUserUuid: string
  onBack: () => void
  onEdit?: (actionUuid: string) => void
  onOpenGraph: (graphUuid: string) => void
  onOpenExpression?: (graphUuid: string, expressionUuid: string) => void
}

/** 独立整页的个人行动详情：统一纯净阅读排版，作者可进入独立编辑页或删除，底部展示支撑的观点卡片并直达引文图。 */
export function PersonalActionDetail({
  actionUuid,
  currentUserUuid,
  onBack,
  onEdit,
  onOpenGraph,
  onOpenExpression,
}: Props) {
  const queryClient = useQueryClient()
  const { showToast } = useToast()
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false)
  const [activeSkillUuid, setActiveSkillUuid] = useState<string | null>(null)

  const detail = useQuery({
    queryKey: personalActionKeys.detail(actionUuid),
    queryFn: ({ signal }) => readPersonalAction(actionUuid, signal),
    enabled: Boolean(actionUuid),
  })

  useEffect(() => {
    if (detail.data?.title) setCurrentRouteTitle(detail.data.title)
  }, [detail.data?.title])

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
      <section className="w-full pt-6 pb-16">
        <ListSkeleton rows={4} />
      </section>
    )
  }

  if (detail.isError || !detail.data) {
    return (
      <section className="w-full pt-6 pb-16">
        <div className="empty-state">
          <p>{detail.error instanceof Error ? detail.error.message : '行动记录不存在或已删除'}</p>
          <button type="button" className="quiet-button" onClick={onBack}>返回上一页</button>
        </div>
      </section>
    )
  }

  const action = detail.data
  const isOwner = Boolean(currentUserUuid && currentUserUuid === action.authorUuid)
  const authorName = action.author?.name ?? action.authorUuid
  const authorProfile = action.author
    ? { uuid: action.author.uuid, name: action.author.name, avatar: action.author.avatar, email: '', bio: '', gender: 'unknown' as const, activeDays: 0 }
    : undefined
  const linked = action.linkedExpressions ?? []
  const updatedDiffers = Boolean(action.updatedAt && action.updatedAt !== action.createdAt)
  const showLinkedSection = linked.length > 0 || isOwner

  const handleOpenExpression = (graphUuid: string, expressionUuid: string) => {
    if (onOpenExpression) {
      onOpenExpression(graphUuid, expressionUuid)
      return
    }
    onOpenGraph(graphUuid)
  }

  return (
    <article className="w-full pt-6 pb-16">
      <header className="border-b border-line/70 pb-5">
        <h1 className="text-2xl font-semibold leading-[1.45] tracking-[-.025em] wrap-break-word text-ink">
          {action.title.trim() || '无标题行动'}
        </h1>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-xs leading-5 text-muted">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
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
          </div>

          {isOwner && (
            <div className="flex items-center gap-2">
              {onEdit && (
                <button
                  type="button"
                  className="quiet-button !h-8 !px-3 text-xs"
                  onClick={() => onEdit(action.uuid)}
                >
                  <Pencil size={13} />
                  编辑
                </button>
              )}
              <button
                type="button"
                className="quiet-button !h-8 !px-3 text-xs text-muted hover:border-coral/40 hover:bg-coral/8 hover:text-coral"
                disabled={deleteMutation.isPending}
                onClick={() => setConfirmDeleteOpen(true)}
              >
                <Trash2 size={13} />
                删除
              </button>
            </div>
          )}
        </div>
      </header>

      {action.skills && action.skills.length > 0 && (
        <section className="mt-4 flex flex-wrap items-center gap-2" data-action-skills="true">
          <span className="inline-flex items-center gap-1 text-xs font-medium text-muted">
            <Sparkles size={12} className="text-signal" />
            使用 Skill：
          </span>
          {action.skills.map((skill) => (
            skill.removed ? (
              <span
                key={`${skill.skillUuid}-${skill.name}`}
                className="inline-flex items-center gap-1 rounded-full border border-dashed border-line bg-soft/60 px-2.5 py-0.5 text-xs text-muted"
                title="该 Skill 已被作者从个人清单中移除"
              >
                曾使用 Skill：{skill.name}（已移除）
              </span>
            ) : (
              <button
                key={skill.skillUuid}
                type="button"
                onClick={() => setActiveSkillUuid(skill.skillUuid)}
                title={skill.summary || `查看 Skill：${skill.name}`}
                className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-signal/25 bg-signal-soft/75 px-2.5 py-0.5 text-xs font-medium text-signal transition hover:border-signal hover:bg-signal hover:text-on-signal focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal"
              >
                <span>{skill.name}</span>
              </button>
            )
          ))}
        </section>
      )}

      <section className="mt-6 text-[15px] leading-[1.85] text-ink">
        <MarkdownContent markdown={action.markdown} images={action.images} />
      </section>

      {showLinkedSection && (
        <section className="mt-10 border-t border-line/70 pt-6" data-linked-expressions>
          <div className="mb-3.5 flex items-center justify-between gap-3">
            <h2 className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink">
              <Lightbulb size={15} className="text-signal" />
              支撑的观点
            </h2>
            {linked.length > 0 && (
              <span className="text-xs tabular-nums text-muted">{linked.length} 条</span>
            )}
          </div>

          {linked.length > 0 ? (
            <ul className="grid min-w-0 grid-cols-1 gap-2.5">
              {linked.map((expr) => {
                const exprTitle = expr.title?.trim() || '无标题观点'
                return (
                  <li key={expr.uuid} className="min-w-0">
                    <div className="group relative isolate flex min-w-0 items-start gap-3 overflow-hidden rounded-xl border border-line/80 bg-surface px-4 py-3.5 transition-all duration-200 hover:-translate-y-[1px] hover:border-signal/35 hover:bg-signal-soft/25 hover:shadow-[0_6px_18px_-10px_color-mix(in_srgb,var(--signal)_28%,transparent)]">
                      <button
                        type="button"
                        onClick={() => handleOpenExpression(expr.graphUuid, expr.uuid)}
                        title={`查看观点：${exprTitle}`}
                        className="absolute inset-0 z-0 cursor-pointer rounded-xl border-0 bg-transparent p-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal"
                      />
                      <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg bg-signal-soft text-signal transition-colors duration-200 group-hover:bg-signal group-hover:text-on-signal">
                        <Lightbulb size={14} strokeWidth={2} />
                      </span>
                      <div className="pointer-events-none relative min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-3">
                          <h3 className="min-w-0 flex-1 truncate text-sm font-semibold leading-6 text-ink transition-colors group-hover:text-signal">
                            {exprTitle}
                          </h3>
                          <div className="flex shrink-0 items-center gap-1.5 pt-0.5 text-xs text-muted">
                            <time
                              className="tabular-nums"
                              dateTime={expr.createdAt}
                              title={formatFullPublicationTime(expr.createdAt)}
                            >
                              {formatPublicationTime(expr.createdAt)}
                            </time>
                            <ArrowUpRight
                              size={14}
                              className="-translate-x-1 text-muted opacity-0 transition-all duration-200 group-hover:translate-x-0 group-hover:text-signal group-hover:opacity-100"
                            />
                          </div>
                        </div>
                        <div className="pointer-events-auto relative z-10 mt-1.5 inline-flex max-w-full">
                          <GraphContextLink id={expr.graphUuid} title={expr.graphTitle} onOpen={onOpenGraph} />
                        </div>
                      </div>
                    </div>
                  </li>
                )
              })}
            </ul>
          ) : (
            <div className="rounded-xl border border-dashed border-line bg-surface/40 px-4 py-5 text-center text-xs text-muted">
              写观点时选用这条行动作为依据，关联观点会出现在这里。
            </div>
          )}
        </section>
      )}

      {activeSkillUuid && (
        <SkillDetailDialog
          skillUuid={activeSkillUuid}
          currentUserUuid={currentUserUuid}
          onClose={() => setActiveSkillUuid(null)}
        />
      )}

      {confirmDeleteOpen && (
        <Dialog
          open={confirmDeleteOpen}
          onOpenChange={setConfirmDeleteOpen}
          eyebrow="删除行动"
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
    </article>
  )
}
