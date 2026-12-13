import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { extractReferencedAssetUuids } from '../../entities/action/lib/action-markdown'
import {
  createPersonalAction,
  personalActionKeys,
} from '../../entities/personal-action/api/personal-actions'
import type { PersonalActionImageInput, PersonalActionView } from '../../entities/personal-action/model/types'
import type { PostImage } from '../../shared/model/content'
import { useToast } from '../../shared/ui/toast/useToast'
import { ActionMarkdownEditor } from './ActionMarkdownEditor'

type Props = {
  onBack: () => void
  onCreated: (action: PersonalActionView) => void
}

function buildCreateImages(markdown: string, previewImages: PostImage[]): PersonalActionImageInput[] {
  const byAsset = new Map<string, PostImage>()
  for (const img of previewImages) {
    if (img.assetUuid) byAsset.set(img.assetUuid.toLowerCase(), img)
  }
  const out: PersonalActionImageInput[] = []
  const seen = new Set<string>()
  for (const rawUuid of extractReferencedAssetUuids(markdown)) {
    const key = rawUuid.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    const found = byAsset.get(key)
    out.push({ assetUuid: found?.assetUuid ?? rawUuid, altText: found?.alt ?? '' })
  }
  return out
}

/** 个人行动库新建页面：复用完整 Markdown 写作台（编辑/分栏/预览、标准工具栏、选图/粘贴/拖拽上传图片与字数统计）。 */
export function PersonalActionComposer({ onBack, onCreated }: Props) {
  const queryClient = useQueryClient()
  const { showToast } = useToast()
  const [title, setTitle] = useState('')
  const [titleTouched, setTitleTouched] = useState(false)
  const trimmedTitle = title.trim()
  const titleEmptyError = titleTouched && !trimmedTitle

  const createMutation = useMutation({
    mutationFn: (payload: { title: string; markdown: string; images: PersonalActionImageInput[] }) =>
      createPersonalAction(payload),
    onSuccess: (saved) => {
      void queryClient.invalidateQueries({ queryKey: personalActionKeys.all })
      void queryClient.invalidateQueries({ queryKey: ['profiles'] })
      showToast({ message: '已保存到个人行动库' })
      onCreated(saved)
    },
  })

  return (
    <ActionMarkdownEditor
      title="记录行动"
      badge="个人行动库"
      defaultView="edit"
      placeholder="支持 Markdown 记录真实做过的事、关键变量、耗时与实测结果，写观点时可随时复用为依据。"
      submitLabel="发布行动"
      submittingLabel="发布中…"
      submitDisabled={!trimmedTitle}
      onBack={onBack}
      contextBar={(
        <div className={`rounded-xl border bg-surface px-4 py-2.5 transition-colors ${titleEmptyError ? 'border-coral/70' : 'border-line'}`}>
          <label className="sr-only" htmlFor="personal-action-create-title">行动标题（必填）</label>
          <input
            id="personal-action-create-title"
            type="text"
            required
            maxLength={120}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            onBlur={() => setTitleTouched(true)}
            placeholder="行动标题（必填，例如：中小火慢熬番茄对照实验）"
            className="w-full border-0 bg-transparent text-base font-semibold text-ink outline-none placeholder:font-normal placeholder:text-muted/65"
          />
          {titleEmptyError && <p className="mt-1 text-xs text-coral">请填写行动标题</p>}
        </div>
      )}
      onSubmit={async (markdown, previewImages) => {
        if (!trimmedTitle) {
          setTitleTouched(true)
          return false
        }
        await createMutation.mutateAsync({
          title: trimmedTitle,
          markdown,
          images: buildCreateImages(markdown, previewImages),
        })
        return true
      }}
    />
  )
}
