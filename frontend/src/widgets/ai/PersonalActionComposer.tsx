import { useState, type KeyboardEvent } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { extractReferencedAssetUuids } from '../../entities/action/lib/action-markdown'
import { PERSONAL_ACTION_TITLE_LIMIT } from '../../entities/action/model/limits'
import {
  createPersonalAction,
  personalActionKeys,
} from '../../entities/personal-action/api/personal-actions'
import type { PersonalActionImageInput, PersonalActionView } from '../../entities/personal-action/model/types'
import type { PostImage } from '../../shared/model/content'
import { useToast } from '../../shared/ui/toast/useToast'
import { ActionMarkdownEditor } from './ActionMarkdownEditor'

const TITLE_COUNTER_THRESHOLD = 48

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

/** 个人行动库新建页面：一体式文档写作卡（标题 + 精简工具栏 + 编辑/预览 + 粘贴/拖拽上传图片与快捷发布）。 */
export function PersonalActionComposer({ onBack, onCreated }: Props) {
  const queryClient = useQueryClient()
  const { showToast } = useToast()
  const [title, setTitle] = useState('')
  const [titleTouched, setTitleTouched] = useState(false)
  const trimmedTitle = title.trim()
  const titleLength = [...title].length
  const titleEmptyError = titleTouched && !trimmedTitle

  const handleTitleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== 'Enter') return
    event.preventDefault()
    document.getElementById('node-action')?.focus()
  }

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
      backLabel="返回我的"
      defaultView="edit"
      allowSplit={false}
      compactToolbar
      fillHeight
      placeholder="写下这次行动的过程、观察与结果…"
      submitLabel="发布行动"
      submittingLabel="发布中…"
      submitDisabled={!trimmedTitle}
      onBack={onBack}
      documentHeader={(
        <div className="shrink-0 border-b border-line bg-surface px-4 py-3.5">
          <div className="flex items-center gap-3">
            <label className="sr-only" htmlFor="personal-action-create-title">行动标题</label>
            <input
              id="personal-action-create-title"
              type="text"
              required
              maxLength={PERSONAL_ACTION_TITLE_LIMIT}
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              onBlur={() => setTitleTouched(true)}
              onKeyDown={handleTitleKeyDown}
              placeholder="请输入行动标题"
              className="min-w-0 flex-1 border-0 bg-transparent text-lg font-semibold leading-7 tracking-[-.015em] text-ink outline-none placeholder:font-normal placeholder:text-muted/60"
            />
            {titleLength >= TITLE_COUNTER_THRESHOLD && (
              <span className={`shrink-0 text-[11px] tabular-nums ${titleLength >= PERSONAL_ACTION_TITLE_LIMIT ? 'font-medium text-coral' : 'text-muted'}`}>
                {titleLength}/{PERSONAL_ACTION_TITLE_LIMIT}
              </span>
            )}
          </div>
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
