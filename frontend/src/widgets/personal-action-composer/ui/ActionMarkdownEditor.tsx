import { Check, Loader2 } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type ClipboardEvent, type DragEvent, type KeyboardEvent, type ReactNode, type SubmitEvent } from 'react'
import { ACTION_CONTENT_LIMIT, ACTION_IMAGE_LIMIT } from '../../../entities/personal-action/model/limits'
import type { DraftScope } from '../../../entities/draft/api/drafts'
import { useCloudDraft } from '../../../features/draft/model/useCloudDraft'
import type { PostImage } from '../../../shared/model/content'
import { LocalDraftControls } from '../../../shared/ui/LocalDraftControls'
import { MarkdownContent } from '../../../shared/ui/MarkdownContent'
import { BackButton } from '../../../shared/ui/navigation/BackButton'
import {
  applyMarkdownFormat,
  applyMarkdownUrlPaste,
  countUploadingImagePlaceholders,
  extractReferencedAssetUuids,
  isActionComposerDraft,
  resolveActionPreviewImages,
  type ActionComposerDraft,
  type ActionEditorView,
  type MarkdownFormatAction,
  type MarkdownFormatResult,
} from '../../../entities/personal-action/lib/action-markdown'
import { collectClipboardImages, retainUsedDraftImages, useMarkdownImageUpload } from '../model/useMarkdownImageUpload'
import { MarkdownEditorToolbar } from './MarkdownEditorToolbar'

const shortcutActionMap: Record<string, MarkdownFormatAction> = {
  b: 'bold',
  i: 'italic',
  e: 'inline-code',
  k: 'link',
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

/** 个人行动的通用 Markdown 写作台：支持编辑/分栏/预览、标准工具栏、图片上传与云端草稿保护。 */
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
  const [dragging, setDragging] = useState(false)
  const [error, setError] = useState('')
  const textareaRef = useRef<HTMLTextAreaElement>(null)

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

  const { uploading, uploadProgress, imageError, localImageUrls, uploadImageFiles } = useMarkdownImageUpload({
    ready: draft.ready,
    publishing,
    imageLimit,
    textareaRef,
    latestDraftRef,
    draftImages,
    commitDraft,
    applyEditResult,
  })

  const valid = draft.ready && trimmed.length > 0 && !overLimit && !imageOverLimit && !uploading && uploadingPlaceholderCount === 0 && (!requireChange || changed) && !submitDisabled

  const insertFormat = (action: MarkdownFormatAction) => {
    const element = textareaRef.current
    if (!element || !draft.ready || publishing) return
    const result = applyMarkdownFormat(markdown, element.selectionStart ?? 0, element.selectionEnd ?? 0, action)
    applyEditResult(element, result)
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
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false)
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
        setError('状态已变化，请刷新后重试')
        return
      }
      await draft.remove()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '提交失败，请重试')
    } finally {
      setPublishing(false)
    }
  }

  return (
    <section className={fillHeight ? 'flex min-h-0 w-full flex-1 flex-col pb-2 max-[1000px]:block max-[1000px]:pb-12' : 'w-full pb-12'}>
      <form className={fillHeight ? 'flex min-h-0 flex-1 flex-col gap-4 max-[1000px]:grid' : 'grid gap-4'} onSubmit={submit}>
        <header className="flex min-h-[66px] shrink-0 flex-wrap items-center justify-between gap-3 border-b border-line max-[768px]:min-h-[52px] max-[768px]:py-2">
          <div className="relative flex min-w-0 flex-wrap items-center gap-3 max-[768px]:gap-2">
            <div className="absolute right-full top-1/2 mr-2.5 flex -translate-y-1/2 max-[768px]:static max-[768px]:mr-0 max-[768px]:shrink-0 max-[768px]:translate-y-0">
              <BackButton label={backLabel} onBack={onBack} />
            </div>
            <h1 className="text-[22px] font-semibold tracking-tight text-ink max-[768px]:text-lg">{title}</h1>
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
          <MarkdownEditorToolbar
            view={view}
            onViewChange={setView}
            allowSplit={allowSplit}
            compactToolbar={compactToolbar}
            ready={draft.ready}
            publishing={publishing}
            uploading={uploading}
            uploadProgress={uploadProgress}
            referencedImageCount={referencedAssetUuids.length}
            imageLimit={imageLimit}
            imageOverLimit={imageOverLimit}
            count={count}
            contentLimit={contentLimit}
            overLimit={overLimit}
            onInsertFormat={insertFormat}
            onUploadFiles={(files) => { void uploadImageFiles(files) }}
          />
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
