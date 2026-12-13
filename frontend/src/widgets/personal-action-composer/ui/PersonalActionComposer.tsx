import { useMemo, useState, type KeyboardEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ACTION_DRAFT_SCHEMA_VERSION, extractReferencedAssetUuids } from '../../../entities/personal-action/lib/action-markdown'
import type { DraftScope } from '../../../entities/draft/api/drafts'
import {
  PERSONAL_ACTION_CONTENT_LIMIT,
  PERSONAL_ACTION_IMAGE_LIMIT,
  PERSONAL_ACTION_TITLE_LIMIT,
} from '../../../entities/personal-action/model/limits'
import {
  createPersonalAction,
  personalActionKeys,
  readPersonalAction,
  updatePersonalAction,
} from '../../../entities/personal-action/api/personal-actions'
import type { PersonalActionImageInput, PersonalActionView } from '../../../entities/personal-action/model/types'
import type { PostImage } from '../../../shared/model/content'
import { ListSkeleton } from '../../../shared/ui/ListSkeleton'
import { useToast } from '../../../shared/ui/toast/useToast'
import { ActionMarkdownEditor } from './ActionMarkdownEditor'

const TITLE_COUNTER_THRESHOLD = 48

type Props = {
  /** 传入行动 UUID 时进入编辑模式，未传则为新建模式。 */
  actionUuid?: string
  onBack: () => void
  onCreated: (action: PersonalActionView) => void
}

function buildActionImages(markdown: string, previewImages: PostImage[]): PersonalActionImageInput[] {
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

type FormProps = {
  editing?: PersonalActionView
  onBack: () => void
  onSaved: (action: PersonalActionView) => void
}

function PersonalActionEditorForm({ editing, onBack, onSaved }: FormProps) {
  const queryClient = useQueryClient()
  const { showToast } = useToast()
  const isEdit = Boolean(editing)
  const initialTitle = editing?.title ?? ''
  const [title, setTitle] = useState(initialTitle)
  const [titleTouched, setTitleTouched] = useState(false)
  const trimmedTitle = title.trim()
  const titleLength = [...title].length
  const titleEmptyError = titleTouched && !trimmedTitle
  const titleChanged = isEdit && trimmedTitle !== initialTitle.trim()

  const initialImages = useMemo<PostImage[]>(
    () => (editing?.images ?? []).map((img) => ({ assetUuid: img.assetUuid, url: img.url, alt: img.alt })),
    [editing?.images],
  )
  const draftScope = useMemo<DraftScope | undefined>(
    () => (isEdit ? undefined : { type: 'personal_action' }),
    [isEdit],
  )

  const handleTitleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== 'Enter') return
    event.preventDefault()
    document.getElementById('node-action')?.focus()
  }

  const saveMutation = useMutation({
    mutationFn: (payload: { title: string; markdown: string; images: PersonalActionImageInput[] }) => {
      if (editing) {
        return updatePersonalAction({
          actionUuid: editing.uuid,
          title: payload.title,
          markdown: payload.markdown,
          images: payload.images,
          version: editing.version,
        })
      }
      return createPersonalAction(payload)
    },
    onSuccess: (saved) => {
      if (editing) {
        queryClient.setQueryData(personalActionKeys.detail(editing.uuid), (prev: PersonalActionView | undefined) => (
          prev ? { ...prev, ...saved, linkedExpressions: prev.linkedExpressions } : saved
        ))
      }
      void queryClient.invalidateQueries({ queryKey: personalActionKeys.all })
      void queryClient.invalidateQueries({ queryKey: ['profiles'] })
      showToast({ message: isEdit ? '行动已保存' : '已保存到个人行动库' })
      onSaved(saved)
    },
  })

  return (
    <ActionMarkdownEditor
      title={isEdit ? '编辑行动' : '记录行动'}
      backLabel={isEdit ? '返回行动详情' : '返回我的'}
      initialMarkdown={editing?.markdown ?? ''}
      initialImages={initialImages}
      draftScope={draftScope}
      draftSchemaVersion={ACTION_DRAFT_SCHEMA_VERSION}
      draftTitle={isEdit ? undefined : title}
      onDraftTitleChange={isEdit ? undefined : (nextTitle) => {
        setTitle(nextTitle)
        setTitleTouched(false)
      }}
      onDraftSchemaMismatch={() => {
        showToast({ message: '因编辑功能升级，旧行动草稿已自动清空' })
      }}
      defaultView="edit"
      allowSplit={false}
      compactToolbar
      fillHeight
      contentLimit={PERSONAL_ACTION_CONTENT_LIMIT}
      imageLimit={PERSONAL_ACTION_IMAGE_LIMIT}
      requireChange={isEdit}
      externalChanged={titleChanged}
      placeholder="写下这次行动的过程、观察与结果…"
      submitLabel={isEdit ? '保存行动' : '发布行动'}
      submittingLabel={isEdit ? '保存中…' : '发布中…'}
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
        await saveMutation.mutateAsync({
          title: trimmedTitle,
          markdown,
          images: buildActionImages(markdown, previewImages),
        })
        return true
      }}
    />
  )
}

/** 个人行动库新建与编辑共用的写作页面：一体式满高文档写作卡，复用同一套排版与上传交互。 */
export function PersonalActionComposer({ actionUuid, onBack, onCreated }: Props) {
  const detail = useQuery({
    queryKey: personalActionKeys.detail(actionUuid ?? ''),
    queryFn: ({ signal }) => readPersonalAction(actionUuid!, signal),
    enabled: Boolean(actionUuid),
  })

  if (actionUuid) {
    if (detail.isLoading) {
      return (
        <section className="w-full pt-6 pb-12">
          <ListSkeleton rows={4} />
        </section>
      )
    }
    if (detail.isError || !detail.data) {
      return (
        <section className="w-full pt-6 pb-12">
          <div className="empty-state">
            <p>{detail.error instanceof Error ? detail.error.message : '行动记录不存在或已删除'}</p>
            <button type="button" className="quiet-button" onClick={onBack}>返回上一页</button>
          </div>
        </section>
      )
    }
    return (
      <PersonalActionEditorForm
        key={`${detail.data.uuid}:${detail.data.version}`}
        editing={detail.data}
        onBack={onBack}
        onSaved={onCreated}
      />
    )
  }

  return (
    <PersonalActionEditorForm
      onBack={onBack}
      onSaved={onCreated}
    />
  )
}
