import {
  Bold,
  Check,
  Code,
  Columns2,
  Eye,
  Heading2,
  ImagePlus,
  Italic,
  Link2,
  List,
  ListOrdered,
  ListTodo,
  Loader2,
  Minus,
  Pencil,
  Quote,
  SquareCode,
  Strikethrough,
  Table,
} from 'lucide-react'
import { Fragment, useEffect, useMemo, useRef, useState, type ClipboardEvent, type DragEvent, type KeyboardEvent, type ReactNode, type SubmitEvent } from 'react'
import { ACTION_CONTENT_LIMIT, ACTION_IMAGE_LIMIT } from '../../../entities/personal-action/model/limits'
import type { DraftScope } from '../../../entities/draft/api/drafts'
import { useCloudDraft } from '../../../features/draft/model/useCloudDraft'
import { retainImages, uploadImage } from '../../../features/media-upload/api/media'
import { compressImageFile, formatMegabytes, imageCompressionThreshold, imageUploadAccept, imageUploadLimits } from '../../../shared/lib/image'
import type { PostImage } from '../../../shared/model/content'
import { LocalDraftControls } from '../../../shared/ui/LocalDraftControls'
import { MarkdownContent } from '../../../shared/ui/MarkdownContent'
import { BackButton } from '../../../shared/ui/navigation/BackButton'
import {
  applyMarkdownFormat,
  applyMarkdownUrlPaste,
  countUploadingImagePlaceholders,
  defaultActionImageAlt,
  extractReferencedAssetUuids,
  insertUploadingImagePlaceholders,
  isActionComposerDraft,
  removeUploadingImagePlaceholder,
  replaceUploadingImagePlaceholder,
  resolveActionPreviewImages,
  type ActionComposerDraft,
  type ActionEditorView,
  type MarkdownFormatAction,
  type MarkdownFormatResult,
} from '../../../entities/personal-action/lib/action-markdown'

type FormatActionItem = {
  action: MarkdownFormatAction
  label: string
  icon: typeof Heading2
}

const formatActionBeforeImageGroups: FormatActionItem[][] = [
  [
    { action: 'heading', label: '二级标题', icon: Heading2 },
    { action: 'bold', label: '加粗 (Ctrl/⌘+B)', icon: Bold },
    { action: 'italic', label: '斜体 (Ctrl/⌘+I)', icon: Italic },
    { action: 'strikethrough', label: '删除线', icon: Strikethrough },
  ],
  [
    { action: 'list', label: '无序列表', icon: List },
    { action: 'ordered-list', label: '有序列表', icon: ListOrdered },
    { action: 'task-list', label: '任务列表', icon: ListTodo },
    { action: 'quote', label: '引用', icon: Quote },
  ],
]

const codeActionGroup: FormatActionItem[] = [
  { action: 'inline-code', label: '行内代码 (Ctrl/⌘+E)', icon: Code },
  { action: 'code-block', label: '代码块', icon: SquareCode },
  { action: 'link', label: '链接 (Ctrl/⌘+K)', icon: Link2 },
]

const structureTailGroup: FormatActionItem[] = [
  { action: 'table', label: '表格', icon: Table },
  { action: 'divider', label: '分割线', icon: Minus },
]

const compactActionBeforeImageGroups: FormatActionItem[][] = [
  [
    { action: 'heading', label: '二级标题', icon: Heading2 },
    { action: 'bold', label: '加粗 (Ctrl/⌘+B)', icon: Bold },
    { action: 'italic', label: '斜体 (Ctrl/⌘+I)', icon: Italic },
  ],
  [
    { action: 'list', label: '无序列表', icon: List },
    { action: 'ordered-list', label: '有序列表', icon: ListOrdered },
    { action: 'task-list', label: '任务列表', icon: ListTodo },
    { action: 'quote', label: '引用', icon: Quote },
  ],
]

const compactCodeActionGroup: FormatActionItem[] = [
  { action: 'code-block', label: '代码块', icon: SquareCode },
  { action: 'link', label: '链接 (Ctrl/⌘+K)', icon: Link2 },
]

const shortcutActionMap: Record<string, MarkdownFormatAction> = {
  b: 'bold',
  i: 'italic',
  e: 'inline-code',
  k: 'link',
}

const viewOptions: { value: ActionEditorView; label: string; icon: typeof Pencil; splitOnly?: boolean }[] = [
  { value: 'edit', label: '编辑', icon: Pencil },
  { value: 'split', label: '分栏', icon: Columns2, splitOnly: true },
  { value: 'preview', label: '预览', icon: Eye },
]

function collectClipboardImages(dataTransfer: DataTransfer | null): File[] {
  if (!dataTransfer) return []
  const direct = Array.from(dataTransfer.files ?? []).filter((file) => file.type.startsWith('image/'))
  if (direct.length > 0) return direct
  const fromItems: File[] = []
  for (const item of Array.from(dataTransfer.items ?? [])) {
    if (item.kind !== 'file' || !item.type.startsWith('image/')) continue
    const file = item.getAsFile()
    if (file) fromItems.push(file)
  }
  return fromItems
}

function retainUsedDraftImages(markdown: string, draftImages: PostImage[]): PostImage[] | undefined {
  if (draftImages.length === 0) return undefined
  const referenced = new Set(extractReferencedAssetUuids(markdown))
  const kept = draftImages.filter((image) => image.assetUuid && referenced.has(image.assetUuid.toLowerCase()))
  return kept.length > 0 ? kept : undefined
}

export type ActionMarkdownEditorProps = {
  title: string
  badge?: string
  backLabel?: string
  contextBar?: ReactNode
  documentHeader?: ReactNode
  initialMarkdown?: string
  initialImages?: PostImage[]
  draftScope?: DraftScope
  draftSchemaVersion?: number
  draftTitle?: string
  onDraftTitleChange?: (nextTitle: string) => void
  onDraftSchemaMismatch?: () => void
  defaultView?: ActionEditorView
  allowSplit?: boolean
  compactToolbar?: boolean
  fillHeight?: boolean
  contentLimit?: number
  imageLimit?: number
  placeholder: string
  submitLabel: string
  submittingLabel?: string
  submitDisabled?: boolean
  requireChange?: boolean
  externalChanged?: boolean
  onBack: () => void
  onSubmit: (markdown: string, images: PostImage[]) => Promise<boolean>
}

const emptyImages: PostImage[] = []

/** 行动节点的通用 Markdown 写作台：支持编辑/分栏/预览、标准工具栏、图片上传（选图/粘贴/拖拽）与云端草稿保护，供创建和修改行动复用。 */
export function ActionMarkdownEditor({
  title,
  badge,
  backLabel = '返回',
  contextBar,
  documentHeader,
  initialMarkdown = '',
  initialImages = emptyImages,
  draftScope,
  draftSchemaVersion,
  draftTitle,
  onDraftTitleChange,
  onDraftSchemaMismatch,
  defaultView = 'edit',
  allowSplit = true,
  compactToolbar = false,
  fillHeight = false,
  contentLimit = ACTION_CONTENT_LIMIT,
  imageLimit = ACTION_IMAGE_LIMIT,
  placeholder,
  submitLabel,
  submittingLabel = '提交中…',
  submitDisabled = false,
  requireChange = false,
  externalChanged = false,
  onBack,
  onSubmit,
}: ActionMarkdownEditorProps) {
  const [view, setView] = useState<ActionEditorView>(defaultView)
  const [publishing, setPublishing] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [uploadProgress, setUploadProgress] = useState<{ current: number; total: number } | null>(null)
  const [dragging, setDragging] = useState(false)
  const [imageError, setImageError] = useState('')
  const [error, setError] = useState('')
  const [localImageUrls, setLocalImageUrls] = useState<Record<string, string>>({})
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const imageInputRef = useRef<HTMLInputElement>(null)
  const localUrlsRef = useRef<string[]>([])
  const uploadTokenSeqRef = useRef(0)

  useEffect(() => () => {
    for (const url of localUrlsRef.current) {
      URL.revokeObjectURL(url)
    }
  }, [])

  const initialDraftValue: ActionComposerDraft = {
    ...(draftSchemaVersion !== undefined ? { schemaVersion: draftSchemaVersion } : {}),
    ...(draftTitle !== undefined ? { title: draftTitle } : {}),
    markdown: initialMarkdown,
  }
  const initialDraftTitleRef = useRef(draftTitle ?? '')
  const onDraftTitleChangeRef = useRef(onDraftTitleChange)
  onDraftTitleChangeRef.current = onDraftTitleChange

  const draft = useCloudDraft<ActionComposerDraft>({
    scope: draftScope,
    initialValue: initialDraftValue,
    validate: (raw): raw is ActionComposerDraft => isActionComposerDraft(raw, draftSchemaVersion),
    hasContent: (value) => (
      value.markdown.trim() !== initialMarkdown.trim()
      || (draftTitle !== undefined && (value.title ?? '').trim() !== initialDraftTitleRef.current.trim())
      || Boolean(value.images?.length)
    ),
    getAssetUuids: (value) => extractReferencedAssetUuids(value.markdown),
    onRestored: (restoredValue) => {
      if (draftTitle !== undefined && restoredValue.title !== undefined) {
        onDraftTitleChangeRef.current?.(restoredValue.title)
      }
    },
    onSchemaMismatch: onDraftSchemaMismatch,
  })

  const latestDraftRef = useRef(draft.value)
  useEffect(() => {
    latestDraftRef.current = draft.value
  }, [draft.value])

  // 当外部标题输入变化时，将其同步写入同一份云端草稿。
  useEffect(() => {
    if (!draftScope || !draft.ready || draftTitle === undefined) return
    if ((latestDraftRef.current.title ?? '') === draftTitle) return
    const nextDraft: ActionComposerDraft = {
      ...(draftSchemaVersion !== undefined ? { schemaVersion: draftSchemaVersion } : {}),
      ...latestDraftRef.current,
      title: draftTitle,
    }
    latestDraftRef.current = nextDraft
    draft.update(nextDraft)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draftTitle, draft.ready, draftScope, draftSchemaVersion])

  const markdown = draft.value.markdown
  const draftImages = draft.value.images ?? emptyImages
  const referencedAssetUuids = useMemo(() => extractReferencedAssetUuids(markdown), [markdown])
  const previewImages = useMemo(
    () => resolveActionPreviewImages(markdown, initialImages, draftImages),
    [markdown, initialImages, draftImages],
  )
  const trimmed = markdown.trim()
  const count = [...trimmed].length
  const overLimit = count > contentLimit
  const uploadingPlaceholderCount = useMemo(() => countUploadingImagePlaceholders(markdown), [markdown])
  const imageOverLimit = referencedAssetUuids.length > imageLimit
  const changed = trimmed !== initialMarkdown.trim() || externalChanged
  const valid = draft.ready && trimmed.length > 0 && !overLimit && !imageOverLimit && !uploading && uploadingPlaceholderCount === 0 && (!requireChange || changed) && !submitDisabled

  const draftImageSignature = draftImages
    .map((image) => image.assetUuid ?? '')
    .filter(Boolean)
    .join(',')

  useEffect(() => {
    if (!draft.ready || !draftImageSignature) return
    let active = true
    const renew = () => {
      void retainImages(draftImageSignature.split(',')).catch((cause: unknown) => {
        if (active) setImageError(cause instanceof Error ? cause.message : '草稿图片续期失败，请重试')
      })
    }
    renew()
    const timer = window.setInterval(renew, 12 * 60 * 60 * 1000)
    return () => {
      active = false
      window.clearInterval(timer)
    }
  }, [draftImageSignature, draft.ready])

  const commitDraft = (nextMarkdown: string, candidateDraftImages: PostImage[] = latestDraftRef.current.images ?? emptyImages) => {
    const keptImages = retainUsedDraftImages(nextMarkdown, candidateDraftImages)
    const nextDraft: ActionComposerDraft = {
      ...(draftSchemaVersion !== undefined ? { schemaVersion: draftSchemaVersion } : {}),
      ...(draftTitle !== undefined ? { title: draftTitle } : {}),
      markdown: nextMarkdown,
      ...(keptImages ? { images: keptImages } : {}),
    }
    latestDraftRef.current = nextDraft
    draft.update(nextDraft)
  }

  const applyEditResult = (
    element: HTMLTextAreaElement | null,
    result: MarkdownFormatResult,
    candidateDraftImages?: PostImage[],
  ) => {
    commitDraft(result.nextValue, candidateDraftImages)
    if (!element) return
    requestAnimationFrame(() => {
      element.focus()
      element.setSelectionRange(result.selectionStart, result.selectionEnd)
    })
  }

  const insertFormat = (action: MarkdownFormatAction) => {
    const element = textareaRef.current
    if (!element || !draft.ready || publishing) return
    const result = applyMarkdownFormat(markdown, element.selectionStart ?? 0, element.selectionEnd ?? 0, action)
    applyEditResult(element, result)
  }

  const uploadImageFiles = async (files: File[]) => {
    if (!draft.ready || publishing || uploading || files.length === 0) return
    setImageError('')
    const imageFiles = files.filter((file) => file.type.startsWith('image/'))
    if (imageFiles.length === 0) {
      setImageError('仅支持图片文件')
      return
    }
    const currentReferenced = extractReferencedAssetUuids(latestDraftRef.current.markdown)
    const activePlaceholders = countUploadingImagePlaceholders(latestDraftRef.current.markdown)
    const remainingSlots = imageLimit - currentReferenced.length - activePlaceholders
    if (remainingSlots <= 0) {
      setImageError(`行动配图最多支持 ${imageLimit} 张`)
      return
    }
    const queue = imageFiles.slice(0, remainingSlots)
    const truncatedByLimit = imageFiles.length > remainingSlots
    const errors: string[] = []
    const validQueue: { file: File; alt: string; token: string }[] = []

    for (const file of queue) {
      if (file.size > imageUploadLimits.actionImage) {
        errors.push(`「${file.name || '图片'}」超过 ${formatMegabytes(imageUploadLimits.actionImage)} 上限`)
        continue
      }
      uploadTokenSeqRef.current += 1
      validQueue.push({
        file,
        alt: defaultActionImageAlt(file.name),
        token: `u${uploadTokenSeqRef.current}`,
      })
    }

    if (validQueue.length === 0) {
      if (truncatedByLimit) errors.push(`已达 ${imageLimit} 张配图上限，超出部分未上传`)
      if (errors.length > 0) setImageError(errors.join('；'))
      return
    }

    // 选图/粘贴/拖拽瞬间在当前光标插入占位锚点，用户可立刻看到上传反馈并继续编辑任意位置。
    const element = textareaRef.current
    const initStart = element?.selectionStart ?? latestDraftRef.current.markdown.length
    const initEnd = element?.selectionEnd ?? initStart
    const placeholderResult = insertUploadingImagePlaceholders(
      latestDraftRef.current.markdown,
      initStart,
      initEnd,
      validQueue.map(({ alt, token }) => ({ alt, token })),
    )
    applyEditResult(element, placeholderResult)

    setUploading(true)
    setUploadProgress({ current: 1, total: validQueue.length })
    try {
      for (let idx = 0; idx < validQueue.length; idx += 1) {
        const { file, alt, token } = validQueue[idx]
        setUploadProgress({ current: idx + 1, total: validQueue.length })
        try {
          const blob = await compressImageFile(file, {
            maxWidth: 1600,
            maxHeight: 1600,
            quality: file.size > imageCompressionThreshold ? 0.78 : 0.88,
          })
          const asset = await uploadImage(new File([blob], 'action-image.jpg', { type: 'image/jpeg' }))
          await retainImages([asset.assetUuid])
          const objectUrl = URL.createObjectURL(blob)
          localUrlsRef.current.push(objectUrl)
          setLocalImageUrls((current) => ({ ...current, [asset.url]: objectUrl }))

          const activeEl = textareaRef.current
          const liveStart = activeEl?.selectionStart ?? latestDraftRef.current.markdown.length
          const liveEnd = activeEl?.selectionEnd ?? liveStart
          const wasFocused = Boolean(activeEl && document.activeElement === activeEl)
          const replaced = replaceUploadingImagePlaceholder(
            latestDraftRef.current.markdown,
            token,
            { alt, assetUuid: asset.assetUuid },
            liveStart,
            liveEnd,
          )
          if (replaced.found) {
            const nextImages = [...(latestDraftRef.current.images ?? []), { assetUuid: asset.assetUuid, url: asset.url, alt }]
            commitDraft(replaced.nextValue, nextImages)
            if (wasFocused && activeEl) {
              requestAnimationFrame(() => {
                activeEl.setSelectionRange(replaced.selectionStart, replaced.selectionEnd)
              })
            }
          }
        } catch (cause) {
          const activeEl = textareaRef.current
          const liveStart = activeEl?.selectionStart ?? latestDraftRef.current.markdown.length
          const liveEnd = activeEl?.selectionEnd ?? liveStart
          const wasFocused = Boolean(activeEl && document.activeElement === activeEl)
          const removed = removeUploadingImagePlaceholder(latestDraftRef.current.markdown, token, liveStart, liveEnd)
          if (removed.found) {
            commitDraft(removed.nextValue)
            if (wasFocused && activeEl) {
              requestAnimationFrame(() => {
                activeEl.setSelectionRange(removed.selectionStart, removed.selectionEnd)
              })
            }
          }
          errors.push(cause instanceof Error ? cause.message : `「${file.name || '图片'}」上传失败`)
        }
      }
      if (truncatedByLimit) {
        errors.push(`已达 ${imageLimit} 张配图上限，超出部分未上传`)
      }
      if (errors.length > 0) {
        setImageError(errors.join('；'))
      }
    } finally {
      setUploading(false)
      setUploadProgress(null)
    }
  }

  const handleTextareaKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (!(event.metaKey || event.ctrlKey) || event.altKey || event.shiftKey) return
    const action = shortcutActionMap[event.key.toLowerCase()]
    if (!action) return
    event.preventDefault()
    insertFormat(action)
  }

  const handleTextareaPaste = (event: ClipboardEvent<HTMLTextAreaElement>) => {
    const element = textareaRef.current
    if (!element || !draft.ready || publishing) return
    const pastedImages = collectClipboardImages(event.clipboardData)
    if (pastedImages.length > 0) {
      event.preventDefault()
      void uploadImageFiles(pastedImages)
      return
    }
    const pasted = event.clipboardData?.getData('text/plain')
    if (!pasted) return
    const result = applyMarkdownUrlPaste(markdown, element.selectionStart ?? 0, element.selectionEnd ?? 0, pasted)
    if (!result) return
    event.preventDefault()
    applyEditResult(element, result)
  }

  const handleDragOver = (event: DragEvent<HTMLDivElement>) => {
    if (view === 'preview' || !draft.ready || publishing || uploading) return
    if (!Array.from(event.dataTransfer?.types ?? []).includes('Files')) return
    event.preventDefault()
    setDragging(true)
  }

  const handleDragLeave = (event: DragEvent<HTMLDivElement>) => {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
      setDragging(false)
    }
  }

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    setDragging(false)
    if (view === 'preview' || !draft.ready || publishing || uploading) return
    const dropped = Array.from(event.dataTransfer?.files ?? [])
    if (dropped.length === 0) return
    event.preventDefault()
    void uploadImageFiles(dropped)
  }

  const submit = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!valid || publishing) return
    setPublishing(true)
    setError('')
    try {
      const ok = await onSubmit(trimmed, previewImages)
      if (!ok) {
        setError('节点状态已变化，请刷新后重试')
        return
      }
      await draft.remove()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '提交失败，请重试')
    } finally {
      setPublishing(false)
    }
  }

  const renderFormatGroup = (group: FormatActionItem[]) => (
    <>
      {group.map(({ action, label, icon: Icon }) => (
        <button
          key={action}
          type="button"
          title={label}
          disabled={view === 'preview' || !draft.ready || publishing}
          onClick={() => insertFormat(action)}
          className="inline-grid size-7 place-items-center rounded border-0 bg-transparent text-muted transition hover:bg-soft hover:text-ink disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Icon size={15} />
        </button>
      ))}
    </>
  )

  const activeBeforeImageGroups = compactToolbar ? compactActionBeforeImageGroups : formatActionBeforeImageGroups
  const activeCodeGroup = compactToolbar ? compactCodeActionGroup : codeActionGroup
  const activeViewOptions = allowSplit ? viewOptions : viewOptions.filter((option) => !option.splitOnly)

  return (
    <section className={fillHeight ? 'flex min-h-0 w-full flex-1 flex-col pb-2 max-[1000px]:block max-[1000px]:pb-12' : 'w-full pb-12'}>
      <form className={fillHeight ? 'flex min-h-0 flex-1 flex-col gap-4 max-[1000px]:grid' : 'grid gap-4'} onSubmit={submit}>
        <header className="flex min-h-[66px] shrink-0 flex-wrap items-center justify-between gap-3 border-b border-line">
          <div className="relative flex min-w-0 flex-wrap items-center gap-3">
            <div className="absolute right-full top-1/2 mr-2.5 flex -translate-y-1/2">
              <BackButton label={backLabel} onBack={onBack} />
            </div>
            <h1 className="text-[22px] font-semibold tracking-tight text-ink">{title}</h1>
            {badge && <span className="rounded-full bg-soft px-2.5 py-0.5 text-xs text-muted">{badge}</span>}
          </div>
          <div className="ml-auto flex flex-wrap items-center gap-3">
            {draftScope && (
              <LocalDraftControls
                status={draft.status}
                hasDraft={draft.hasDraft}
                savedAt={draft.savedAt}
                restored={draft.restored}
                disabled={publishing || uploading || !draft.ready}
                onDiscard={() => {
                  draft.discard()
                  if (draftTitle !== undefined) onDraftTitleChangeRef.current?.(initialDraftTitleRef.current)
                }}
                onRetry={draft.retry}
              />
            )}
            <button className="primary-button" type="submit" disabled={!valid || publishing}>
              {publishing ? submittingLabel : uploading ? '上传图片中…' : <><Check size={15} />{submitLabel}</>}
            </button>
          </div>
        </header>

        {contextBar}

        <div
          data-dragging={dragging ? 'true' : undefined}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          className={`overflow-hidden rounded-xl border border-line bg-surface transition-colors focus-within:border-signal/45 data-[dragging=true]:border-dashed data-[dragging=true]:border-signal ${fillHeight ? 'flex min-h-0 flex-1 flex-col' : ''}`}
        >
          {documentHeader}
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-line bg-paper/70 px-3 py-2">
            <div className="flex flex-wrap items-center gap-0.5">
              {activeBeforeImageGroups.map((group, groupIndex) => (
                <Fragment key={group[0].action}>
                  {groupIndex > 0 && <span className="mx-1 h-4 w-px bg-line" />}
                  {renderFormatGroup(group)}
                </Fragment>
              ))}
              <span className="mx-1 h-4 w-px bg-line" />
              {renderFormatGroup(activeCodeGroup)}
              <button
                type="button"
                title={uploading ? '正在上传图片…' : `上传图片（支持粘贴截图或拖拽，最多 ${imageLimit} 张）`}
                disabled={view === 'preview' || !draft.ready || publishing || uploading || referencedAssetUuids.length >= imageLimit}
                onClick={() => imageInputRef.current?.click()}
                className="inline-grid size-7 place-items-center rounded border-0 bg-transparent text-muted transition hover:bg-soft hover:text-ink disabled:cursor-not-allowed disabled:opacity-40"
              >
                {uploading ? <Loader2 size={15} className="animate-spin text-signal" /> : <ImagePlus size={15} />}
              </button>
              {!compactToolbar && renderFormatGroup(structureTailGroup)}
              <input
                ref={imageInputRef}
                className="sr-only"
                type="file"
                accept={imageUploadAccept}
                multiple
                title="上传行动图片"
                disabled={!draft.ready || publishing || uploading}
                onChange={(event) => {
                  const files = Array.from(event.target.files ?? [])
                  event.target.value = ''
                  if (files.length > 0) void uploadImageFiles(files)
                }}
              />
            </div>
            <div className="flex items-center gap-3">
              <div className="inline-flex items-center rounded-md border border-line bg-surface p-0.5">
                {activeViewOptions.map(({ value, label, icon: Icon, splitOnly }) => (
                  <button
                    key={value}
                    type="button"
                    data-active={view === value}
                    onClick={() => setView(value)}
                    className={`inline-flex items-center gap-1 rounded px-2 py-1 text-xs text-muted transition hover:text-ink data-[active=true]:bg-signal-soft data-[active=true]:font-medium data-[active=true]:text-signal ${splitOnly ? 'max-[860px]:hidden' : ''}`}
                  >
                    <Icon size={13} />
                    {label}
                  </button>
                ))}
              </div>
              {(referencedAssetUuids.length > 0 || uploading) && (
                <span className={`inline-flex items-center gap-1 text-[11px] tabular-nums ${uploading ? 'font-medium text-signal' : imageOverLimit ? 'font-medium text-coral' : 'text-muted'}`}>
                  {uploading ? (
                    <>
                      <Loader2 size={11} className="animate-spin" />
                      {uploadProgress && uploadProgress.total > 1 ? `上传中 ${uploadProgress.current}/${uploadProgress.total}` : '上传中…'}
                    </>
                  ) : (
                    `图 ${referencedAssetUuids.length}/${imageLimit}`
                  )}
                </span>
              )}
              <span className={`text-[11px] tabular-nums ${overLimit ? 'font-medium text-coral' : 'text-muted'}`}>
                {count}/{contentLimit}
              </span>
            </div>
          </div>

          <div className={view === 'split'
            ? `grid grid-cols-2 divide-x divide-line max-[860px]:grid-cols-1 max-[860px]:divide-x-0 ${fillHeight ? 'min-h-0 flex-1' : ''}`
            : fillHeight
              ? 'flex min-h-0 flex-1 flex-col'
              : ''}
          >
            {view !== 'preview' && (
              <div className={fillHeight ? 'flex min-h-0 flex-1 flex-col bg-surface' : 'bg-surface'}>
                <label className="sr-only" htmlFor="node-action">{title}</label>
                <textarea
                  ref={textareaRef}
                  id="node-action"
                  className={fillHeight
                    ? 'block min-h-[320px] w-full flex-1 resize-none overflow-y-auto border-0 bg-transparent px-4 py-3.5 text-sm leading-7 text-ink outline-none max-[1000px]:h-[56dvh] max-[1000px]:min-h-[420px]'
                    : 'block h-[56dvh] min-h-[420px] max-h-[680px] w-full resize-none overflow-y-auto border-0 bg-transparent px-4 py-3.5 text-sm leading-7 text-ink outline-none'}
                  value={markdown}
                  disabled={!draft.ready || publishing}
                  onChange={(event) => commitDraft(event.target.value)}
                  onKeyDown={handleTextareaKeyDown}
                  onPaste={handleTextareaPaste}
                  placeholder={placeholder}
                />
              </div>
            )}
            {view !== 'edit' && (
              <div className={`${fillHeight ? 'min-h-[320px] flex-1 max-[1000px]:h-[56dvh] max-[1000px]:min-h-[420px]' : 'h-[56dvh] min-h-[420px] max-h-[680px]'} overflow-y-auto overscroll-contain bg-paper/60 px-5 py-4 ${view === 'split' ? 'max-[860px]:hidden' : ''}`}>
                {markdown.trim() ? (
                  <MarkdownContent markdown={markdown} images={previewImages} localImageUrls={localImageUrls} privateMedia />
                ) : (
                  <p className="py-4 text-sm leading-7 text-muted">暂无正文，切换到编辑开始写作。</p>
                )}
              </div>
            )}
          </div>
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-line bg-paper/60 px-4 py-2 text-[11px] text-muted">
            {uploading ? (
              <span className="inline-flex items-center gap-1.5 font-medium text-signal">
                <Loader2 size={12} className="animate-spin" />
                {uploadProgress && uploadProgress.total > 1
                  ? `正在上传图片（${uploadProgress.current}/${uploadProgress.total}）…，可继续编辑正文，完成后自动替换占位`
                  : '正在上传图片…，可继续编辑正文，完成后自动替换占位'}
              </span>
            ) : (
              <span>{dragging ? '松开鼠标即可上传图片并插入正文' : `支持粘贴截图或拖拽上传图片（最多 ${imageLimit} 张）`}</span>
            )}
          </div>
        </div>

        {overLimit && (
          <p className="text-xs text-coral">
            已超出 {contentLimit} 字上限（超出 {count - contentLimit} 字），请精简后再提交
          </p>
        )}
        {imageOverLimit && (
          <p className="text-xs text-coral">
            行动配图最多支持 {imageLimit} 张（当前引用 {referencedAssetUuids.length} 张），请移除多余图片后再提交
          </p>
        )}
        {imageError && <p className="text-xs text-coral">{imageError}</p>}
        {error && <p className="text-sm text-coral">{error}</p>}
      </form>
    </section>
  )
}
