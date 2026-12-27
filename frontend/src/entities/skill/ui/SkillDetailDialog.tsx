import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Sparkles, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { formatFullPublicationTime, formatPublicationTime } from '../../../shared/lib/date'
import { Dialog } from '../../../shared/ui/dialog/Dialog'
import { ListSkeleton } from '../../../shared/ui/ListSkeleton'
import { MarkdownContent } from '../../../shared/ui/MarkdownContent'
import { useToast } from '../../../shared/ui/toast/useToast'
import { deleteUserSkill, readSkillDetail, skillKeys } from '../api/skills'

type SkillDetailDialogProps = {
  skillUuid: string | null
  currentUserUuid?: string
  onClose: () => void
}

/** 展示个人 Skill 当前最新版的完整内容详情，作者本人可移除该 Skill（历史行动保留名称兜底）。 */
export function SkillDetailDialog({ skillUuid, currentUserUuid = '', onClose }: SkillDetailDialogProps) {
  const queryClient = useQueryClient()
  const { showToast } = useToast()
  const [confirmingDelete, setConfirmingDelete] = useState(false)

  const detail = useQuery({
    queryKey: skillKeys.detail(skillUuid ?? ''),
    queryFn: ({ signal }) => readSkillDetail(skillUuid ?? '', signal),
    enabled: Boolean(skillUuid),
  })

  const deleteMutation = useMutation({
    mutationFn: () => deleteUserSkill(skillUuid ?? ''),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: skillKeys.all })
      void queryClient.invalidateQueries({ queryKey: ['personal-actions'] })
      setConfirmingDelete(false)
      showToast({ message: '已移除该 Skill（关联行动中保留名称记录）' })
      onClose()
    },
    onError: (err) => {
      showToast({ message: err instanceof Error ? err.message : '移除失败', kind: 'error' })
    },
  })

  if (!skillUuid) return null

  const skill = detail.data
  const isOwner = Boolean(currentUserUuid && skill && currentUserUuid === skill.userUuid)

  return (
    <Dialog
      open={Boolean(skillUuid)}
      onOpenChange={(open) => {
        if (!open) {
          setConfirmingDelete(false)
          onClose()
        }
      }}
      eyebrow="个人 Skill（最新版）"
      title={skill?.name ?? '加载 Skill 详情…'}
      description={skill?.summary || '查看该个人 Skill 的当前最新版详情'}
      className="w-[min(100%-32px,680px)]"
    >
      {detail.isLoading ? (
        <div className="py-4">
          <ListSkeleton rows={3} />
        </div>
      ) : detail.isError || !skill ? (
        <div className="py-6 text-center text-sm text-muted">
          {detail.error instanceof Error ? detail.error.message : '该 Skill 不存在或已被作者移除'}
        </div>
      ) : (
        <div className="mt-3 grid gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-y border-line/70 py-2.5 text-xs text-muted">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="inline-flex items-center gap-1 font-medium text-signal">
                <Sparkles size={12} />
                关联 {skill.usageCount} 条行动
              </span>
              <time dateTime={skill.updatedAt} title={formatFullPublicationTime(skill.updatedAt)}>
                更新于 {formatPublicationTime(skill.updatedAt)}
              </time>
            </div>
            {isOwner && !confirmingDelete && (
              <button
                type="button"
                className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-muted transition hover:bg-coral/10 hover:text-coral"
                onClick={() => setConfirmingDelete(true)}
              >
                <Trash2 size={12} />
                移除 Skill
              </button>
            )}
          </div>

          {isOwner && confirmingDelete && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-coral/35 bg-coral/8 px-3.5 py-2.5 text-xs text-ink">
              <span>移除后将从个人 Skill 清单隐藏，历史行动仍会保留「曾使用 Skill：{skill.name}（已移除）」。</span>
              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  className="quiet-button !h-7 !px-2.5 text-xs"
                  disabled={deleteMutation.isPending}
                  onClick={() => setConfirmingDelete(false)}
                >
                  取消
                </button>
                <button
                  type="button"
                  className="primary-button !h-7 !px-3 bg-coral text-xs hover:bg-coral/90"
                  disabled={deleteMutation.isPending}
                  onClick={() => deleteMutation.mutate()}
                >
                  {deleteMutation.isPending ? '移除中…' : '确认移除'}
                </button>
              </div>
            </div>
          )}

          {skill.content?.trim() ? (
            <div className="max-h-[56vh] overflow-y-auto rounded-lg border border-line/70 bg-paper/50 p-4 thin-scroll text-sm leading-7">
              <MarkdownContent markdown={skill.content} />
            </div>
          ) : (
            <div className="rounded-lg border border-dashed border-line bg-surface/40 px-4 py-6 text-center text-xs text-muted">
              该 Skill 暂未同步完整正文，仅记录了名称与简介。
            </div>
          )}
        </div>
      )}
    </Dialog>
  )
}
