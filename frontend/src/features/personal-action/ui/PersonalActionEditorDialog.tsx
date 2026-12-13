import { useEffect, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { PERSONAL_ACTION_CONTENT_LIMIT, PERSONAL_ACTION_TITLE_LIMIT } from '../../../entities/personal-action/model/limits'
import {
  createPersonalAction,
  personalActionKeys,
  updatePersonalAction,
} from '../../../entities/personal-action/api/personal-actions'
import type { PersonalActionView } from '../../../entities/personal-action/model/types'
import { Dialog } from '../../../shared/ui/dialog/Dialog'
import { useToast } from '../../../shared/ui/toast/useToast'

type Props = {
  open: boolean
  editing?: PersonalActionView | null
  onOpenChange: (open: boolean) => void
  onSaved?: (action: PersonalActionView) => void
}

/** 个人行动库的新建与编辑弹窗；行动归属本人无需绑定图，可被多张图下的表达反复选用。 */
export function PersonalActionEditorDialog({ open, editing, onOpenChange, onSaved }: Props) {
  const queryClient = useQueryClient()
  const { showToast } = useToast()
  const [title, setTitle] = useState('')
  const [markdown, setMarkdown] = useState('')
  const [errorText, setErrorText] = useState('')

  useEffect(() => {
    if (!open) return
    setTitle(editing?.title ?? '')
    setMarkdown(editing?.markdown ?? '')
    setErrorText('')
  }, [open, editing])

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (editing) {
        return updatePersonalAction({
          actionUuid: editing.uuid,
          title: title.trim(),
          markdown: markdown.trim(),
          version: editing.version,
        })
      }
      return createPersonalAction({
        title: title.trim(),
        markdown: markdown.trim(),
      })
    },
    onSuccess: (saved) => {
      void queryClient.invalidateQueries({ queryKey: personalActionKeys.all })
      void queryClient.invalidateQueries({ queryKey: ['profiles'] })
      showToast({ message: editing ? '行动已更新' : '已保存到个人行动库' })
      onSaved?.(saved)
      onOpenChange(false)
    },
    onError: (err) => {
      setErrorText(err instanceof Error ? err.message : '保存失败，请稍后重试')
    },
  })

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault()
    if (!title.trim()) {
      setErrorText('请填写行动标题')
      return
    }
    if ([...title.trim()].length > PERSONAL_ACTION_TITLE_LIMIT) {
      setErrorText(`行动标题不能超过 ${PERSONAL_ACTION_TITLE_LIMIT} 字`)
      return
    }
    if (!markdown.trim()) {
      setErrorText('请填写行动过程或实测记录')
      return
    }
    if ([...markdown.trim()].length > PERSONAL_ACTION_CONTENT_LIMIT) {
      setErrorText(`行动正文不能超过 ${PERSONAL_ACTION_CONTENT_LIMIT} 字`)
      return
    }
    setErrorText('')
    saveMutation.mutate()
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      eyebrow="个人行动库"
      title={editing ? '修改行动记录' : '记录一条新行动'}
      description="记录真实做过的事，后续可在任意引文图写观点时选用为依据。"
      className="w-[min(100%-32px,620px)]"
    >
      <form className="mt-4 grid gap-4" onSubmit={handleSubmit}>
        <label className="grid gap-1.5 text-sm">
          <span className="font-medium text-ink">行动标题</span>
          <input
            type="text"
            required
            maxLength={PERSONAL_ACTION_TITLE_LIMIT}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="请输入行动标题"
            className="h-10 rounded-lg border border-line bg-paper px-3 text-sm text-ink outline-none transition focus:border-signal"
          />
        </label>
        <label className="grid gap-1.5 text-sm">
          <span className="font-medium text-ink">行动实录（支持 Markdown）</span>
          <textarea
            rows={7}
            value={markdown}
            onChange={(event) => setMarkdown(event.target.value)}
            placeholder="客观记录你做了什么、关键变量、耗时与真实结果，写观点时平台固定 AI 会直接以此为依据进行推理。"
            className="resize-y rounded-lg border border-line bg-paper p-3 text-sm leading-6 text-ink outline-none transition focus:border-signal"
          />
        </label>
        {errorText && <p className="text-xs text-coral">{errorText}</p>}
        <div className="flex items-center justify-end gap-2.5 pt-1">
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className="rounded-lg border border-line bg-transparent px-4 py-2 text-sm text-muted transition hover:text-ink"
          >
            取消
          </button>
          <button
            type="submit"
            disabled={saveMutation.isPending}
            className="rounded-lg bg-signal px-4 py-2 text-sm font-medium text-white transition hover:opacity-90 disabled:opacity-50"
          >
            {saveMutation.isPending ? '保存中…' : (editing ? '保存修改' : '存入行动库')}
          </button>
        </div>
      </form>
    </Dialog>
  )
}
