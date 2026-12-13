import {
  Bold,
  Check,
  Code,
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
  RotateCcw,
  SquareCode,
  Strikethrough,
  Table,
} from 'lucide-react'
import { Fragment, useEffect, useMemo, useRef, useState, type ClipboardEvent, type DragEvent, type KeyboardEvent } from 'react'
import {
  applyMarkdownFormat,
  applyMarkdownUrlPaste,
  countUploadingImagePlaceholders,
  defaultActionImageAlt,
  extractReferencedAssetUuids,
  insertUploadingImagePlaceholders,
  removeUploadingImagePlaceholder,
  replaceUploadingImagePlaceholder,
  resolveActionPreviewImages,
  type MarkdownFormatAction,
  type MarkdownFormatResult,
} from '../../../entities/action/lib/action-markdown'
import { ACTION_CONTENT_LIMIT, ACTION_IMAGE_LIMIT, PERSONAL_ACTION_TITLE_LIMIT } from '../../../entities/action/model/limits'
import type { PersonalActionImage, PersonalActionImageInput } from '../../../entities/personal-action/model/types'
import { retainImages, uploadImage } from '../../../features/media-upload/api/media'
import { compressImageFile, formatMegabytes, imageCompressionThreshold, imageUploadAccept, imageUploadLimits } from '../../../shared/lib/image'
import type { PostImage } from '../../../shared/model/content'
import { MarkdownContent } from '../../../shared/ui/MarkdownContent'

type FormatActionItem = {
  action: MarkdownFormatAction
  label: string
  icon: typeof Heading2
}

const formatGroupsBeforeImage: FormatActionItem[][] = [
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

const shortcutActionMap: Record<string, MarkdownFormatAction> = {
  b: 'bold',
  i: 'italic',
  e: 'inline-code',
  k: 'link',
}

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

function buildSaveImages(markdown: string, initialImages: PersonalActionImage[], uploadedImages: PostImage[]): PersonalActionImageInput[] {
  const byAsset = new Map<string, { assetUuid: string; alt: string }>()
  for (const img of [...initialImages, ...uploadedImages]) {
    if (img.assetUuid) byAsset.set(img.assetUuid.toLowerCase(), { assetUuid: img.assetUuid, alt: img.alt })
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
  for (const img of initialImages) {
    if (!img.assetUuid && img.url) {
      out.push({ externalUrl: img.url, altText: img.alt })
    }
  }
  return out
}

type Props = {
  title: string
  initialTitle: string
  initialMarkdown: string
  initialImages: PersonalActionImage[]
  saving: boolean
  onTitleChange: (nextTitle: string) => void
  onSave: (payload: { title: string; markdown: string; images: PersonalActionImageInput[] }) => Promise<void>
}

/** 行动详情页内置 Markdown 框：默认展示预览，支持切换编辑与预览双 Tab、标准格式工具栏、选图/粘贴/拖拽上传图片，有修改时显示保存按钮。 */
export function PersonalActionMarkdownBox({
  title,
  initialTitle,
  initialMarkdown,
  initialImages,
  saving,
  onTitleChange,
  onSave,
}: Props) {
  const [tab, setTab] = useState<'preview' | 'edit'>('preview')
  const [markdown, setMarkdown] = useState(initialMarkdown)
  const [uploadedImages, setUploadedImages] = useState<PostImage[]>([])
  const [localImageUrls, setLocalImageUrls] = useState<Record<string, string>>({})
  const [uploading, setUploading] = useState(false)
  const [uploadProgress, setUploadProgress] = useState<{ current: number; total: number } | null>(null)
  const [dragging, setDragging] = useState(false)
  const [imageError, setImageError] = useState('')
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const imageInputRef = useRef<HTMLInputElement>(null)
  const latestMarkdownRef = useRef(markdown)
  const localUrlsRef = useRef<string[]>([])
  const uploadTokenSeqRef = useRef(0)

  useEffect(() => {
    latestMarkdownRef.current = markdown
  }, [markdown])

  useEffect(() => () => {
    for (const url of localUrlsRef.current) URL.revokeObjectURL(url)
  }, [])

  const initialPostImages = useMemo<PostImage[]>(
    () => initialImages.map((img) => ({ assetUuid: img.assetUuid, url: img.url, alt: img.alt })),
    [initialImages],
  )
  const referencedAssetUuids = useMemo(() => extractReferencedAssetUuids(markdown), [markdown])
  const previewImages = useMemo(
    () => resolveActionPreviewImages(markdown, initialPostImages, uploadedImages),
    [markdown, initialPostImages, uploadedImages],
  )
  const trimmedTitle = title.trim()
  const titleEmpty = trimmedTitle.length === 0
  const trimmedMarkdown = markdown.trim()
  const count = [...trimmedMarkdown].length
  const overLimit = count > ACTION_CONTENT_LIMIT
  const uploadingPlaceholderCount = useMemo(() => countUploadingImagePlaceholders(markdown), [markdown])
  const imageOverLimit = referencedAssetUuids.length > ACTION_IMAGE_LIMIT
  const isDirty = trimmedTitle !== initialTitle.trim() || trimmedMarkdown !== initialMarkdown.trim()
  const canSave = isDirty && !titleEmpty && trimmedMarkdown.length > 0 && !overLimit && !imageOverLimit && !uploading && uploadingPlaceholderCount === 0 && !saving

  const applyEditResult = (element: HTMLTextAreaElement | null, result: MarkdownFormatResult) => {
    latestMarkdownRef.current = result.nextValue
    setMarkdown(result.nextValue)
    if (!element) return
    requestAnimationFrame(() => {
      element.focus()
      element.setSelectionRange(result.selectionStart, result.selectionEnd)
    })
  }

  const insertFormat = (action: MarkdownFormatAction) => {
    const element = textareaRef.current
    if (!element || saving) return
    applyEditResult(element, applyMarkdownFormat(markdown, element.selectionStart ?? 0, element.selectionEnd ?? 0, action))
  }

  const uploadImageFiles = async (files: File[]) => {
    if (saving || uploading || files.length === 0) return
    setImageError('')
    const imageFiles = files.filter((file) => file.type.startsWith('image/'))
    if (imageFiles.length === 0) {
      setImageError('仅支持图片文件')
      return
    }
    const activePlaceholders = countUploadingImagePlaceholders(latestMarkdownRef.current)
    const remainingSlots = ACTION_IMAGE_LIMIT - extractReferencedAssetUuids(latestMarkdownRef.current).length - activePlaceholders
    if (remainingSlots <= 0) {
      setImageError(`行动配图最多支持 ${ACTION_IMAGE_LIMIT} 张`)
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
        token: `e${uploadTokenSeqRef.current}`,
      })
    }

    if (validQueue.length === 0) {
      if (truncatedByLimit) errors.push(`已达 ${ACTION_IMAGE_LIMIT} 张配图上限，超出部分未上传`)
      if (errors.length > 0) setImageError(errors.join('；'))
      return
    }

    const element = textareaRef.current
    const initStart = element?.selectionStart ?? latestMarkdownRef.current.length
    const initEnd = element?.selectionEnd ?? initStart
    const placeholderResult = insertUploadingImagePlaceholders(
      latestMarkdownRef.current,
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
          const liveStart = activeEl?.selectionStart ?? latestMarkdownRef.current.length
          const liveEnd = activeEl?.selectionEnd ?? liveStart
          const wasFocused = Boolean(activeEl && document.activeElement === activeEl)
          const replaced = replaceUploadingImagePlaceholder(
            latestMarkdownRef.current,
            token,
            { alt, assetUuid: asset.assetUuid },
            liveStart,
            liveEnd,
          )
          if (replaced.found) {
            latestMarkdownRef.current = replaced.nextValue
            setMarkdown(replaced.nextValue)
            setUploadedImages((current) => [...current, { assetUuid: asset.assetUuid, url: asset.url, alt }])
            if (wasFocused && activeEl) {
              requestAnimationFrame(() => {
                activeEl.setSelectionRange(replaced.selectionStart, replaced.selectionEnd)
              })
            }
          }
        } catch (cause) {
          const activeEl = textareaRef.current
          const liveStart = activeEl?.selectionStart ?? latestMarkdownRef.current.length
          const liveEnd = activeEl?.selectionEnd ?? liveStart
          const wasFocused = Boolean(activeEl && document.activeElement === activeEl)
          const removed = removeUploadingImagePlaceholder(latestMarkdownRef.current, token, liveStart, liveEnd)
          if (removed.found) {
            latestMarkdownRef.current = removed.nextValue
            setMarkdown(removed.nextValue)
            if (wasFocused && activeEl) {
              requestAnimationFrame(() => {
                activeEl.setSelectionRange(removed.selectionStart, removed.selectionEnd)
              })
            }
          }
          errors.push(cause instanceof Error ? cause.message : `「${file.name || '图片'}」上传失败`)
        }
      }
      if (truncatedByLimit) errors.push(`已达 ${ACTION_IMAGE_LIMIT} 张配图上限，超出部分未上传`)
      if (errors.length > 0) setImageError(errors.join('；'))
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
    if (!element || saving) return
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
    if (tab !== 'edit' || saving || uploading) return
    if (!Array.from(event.dataTransfer?.types ?? []).includes('Files')) return
    event.preventDefault()
    setDragging(true)
  }

  const handleDragLeave = (event: DragEvent<HTMLDivElement>) => {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false)
  }

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    setDragging(false)
    if (tab !== 'edit' || saving || uploading) return
    const dropped = Array.from(event.dataTransfer?.files ?? [])
    if (dropped.length === 0) return
    event.preventDefault()
    void uploadImageFiles(dropped)
  }

  const handleReset = () => {
    onTitleChange(initialTitle)
    setMarkdown(initialMarkdown)
    setImageError('')
  }

  const handleSave = async () => {
    if (!canSave) return
    await onSave({
      title: trimmedTitle,
      markdown: trimmedMarkdown,
      images: buildSaveImages(trimmedMarkdown, initialImages, uploadedImages),
    })
  }

  const renderFormatGroup = (group: FormatActionItem[]) => (
    <>
      {group.map(({ action, label, icon: Icon }) => (
        <button
          key={action}
          type="button"
          title={label}
          disabled={saving}
          onClick={() => insertFormat(action)}
          className="inline-grid size-7 cursor-pointer place-items-center rounded border-0 bg-transparent text-muted transition hover:bg-soft hover:text-ink disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Icon size={15} />
        </button>
      ))}
    </>
  )

  return (
    <section
      data-dragging={dragging ? 'true' : undefined}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className="mt-6 overflow-hidden rounded-xl border border-line bg-surface transition-colors data-[dragging=true]:border-dashed data-[dragging=true]:border-signal"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-paper/80 px-3 py-2">
        <div className="inline-flex items-center rounded-md border border-line bg-surface p-0.5">
          <button
            type="button"
            data-active={tab === 'preview'}
            onClick={() => setTab('preview')}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded px-2.5 py-1 text-xs text-muted transition hover:text-ink data-[active=true]:bg-signal-soft data-[active=true]:font-medium data-[active=true]:text-signal"
          >
            <Eye size={13} />
            预览
          </button>
          <button
            type="button"
            data-active={tab === 'edit'}
            onClick={() => setTab('edit')}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded px-2.5 py-1 text-xs text-muted transition hover:text-ink data-[active=true]:bg-signal-soft data-[active=true]:font-medium data-[active=true]:text-signal"
          >
            <Pencil size={13} />
            编辑
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {tab === 'edit' && (
            <>
              {(referencedAssetUuids.length > 0 || uploading) && (
                <span className={`text-[11px] tabular-nums ${imageOverLimit ? 'font-medium text-coral' : 'text-muted'}`}>
                  {uploading ? '图片上传中…' : `图 ${referencedAssetUuids.length}/${ACTION_IMAGE_LIMIT}`}
                </span>
              )}
              <span className={`text-[11px] tabular-nums ${overLimit ? 'font-medium text-coral' : 'text-muted'}`}>
                {count}/{ACTION_CONTENT_LIMIT}
              </span>
            </>
          )}
          {isDirty && (
            <>
              <button
                type="button"
                className="quiet-button !h-7 !px-2.5 text-xs"
                disabled={saving || uploading}
                onClick={handleReset}
                title="还原未保存的修改"
              >
                <RotateCcw size={12} />
                还原
              </button>
              <button
                type="button"
                className="primary-button !h-7 !px-3 text-xs"
                disabled={!canSave}
                onClick={() => { void handleSave() }}
              >
                <Check size={13} />
                {saving ? '保存中…' : uploading ? '上传中…' : '保存'}
              </button>
            </>
          )}
        </div>
      </div>

      {tab === 'edit' && (
        <div className="flex flex-wrap items-center gap-0.5 border-b border-line/70 bg-paper/40 px-3 py-1.5">
          {formatGroupsBeforeImage.map((group, idx) => (
            <Fragment key={group[0].action}>
              {idx > 0 && <span className="mx-1 h-4 w-px bg-line" />}
              {renderFormatGroup(group)}
            </Fragment>
          ))}
          <span className="mx-1 h-4 w-px bg-line" />
          {renderFormatGroup(codeActionGroup)}
          <button
            type="button"
            title={uploading ? '正在上传图片…' : `上传图片（支持粘贴截图或拖拽，最多 ${ACTION_IMAGE_LIMIT} 张）`}
            disabled={saving || uploading || referencedAssetUuids.length >= ACTION_IMAGE_LIMIT}
            onClick={() => imageInputRef.current?.click()}
            className="inline-grid size-7 cursor-pointer place-items-center rounded border-0 bg-transparent text-muted transition hover:bg-soft hover:text-ink disabled:cursor-not-allowed disabled:opacity-40"
          >
            {uploading ? <Loader2 size={15} className="animate-spin text-signal" /> : <ImagePlus size={15} />}
          </button>
          {renderFormatGroup(structureTailGroup)}
          <input
            ref={imageInputRef}
            className="sr-only"
            type="file"
            accept={imageUploadAccept}
            multiple
            title="上传行动图片"
            disabled={saving || uploading}
            onChange={(event) => {
              const files = Array.from(event.target.files ?? [])
              event.target.value = ''
              if (files.length > 0) void uploadImageFiles(files)
            }}
          />
        </div>
      )}

      {tab === 'edit' ? (
        <div className="bg-surface">
          <div className="border-b border-line/60 px-4 py-2.5">
            <label className="sr-only" htmlFor="personal-action-title-input">行动标题</label>
            <input
              id="personal-action-title-input"
              type="text"
              required
              maxLength={PERSONAL_ACTION_TITLE_LIMIT}
              value={title}
              disabled={saving}
              onChange={(event) => onTitleChange(event.target.value)}
              placeholder="请输入行动标题"
              className="w-full border-0 bg-transparent text-base font-semibold text-ink outline-none placeholder:text-muted/60"
            />
          </div>
          <label className="sr-only" htmlFor="personal-action-markdown-input">行动正文</label>
          <textarea
            ref={textareaRef}
            id="personal-action-markdown-input"
            className="block min-h-[360px] w-full resize-y border-0 bg-transparent px-4 py-3.5 text-sm leading-7 text-ink outline-none"
            value={markdown}
            disabled={saving}
            onChange={(event) => {
              latestMarkdownRef.current = event.target.value
              setMarkdown(event.target.value)
            }}
            onKeyDown={handleTextareaKeyDown}
            onPaste={handleTextareaPaste}
            placeholder="写下这次行动的过程、观察与结果…"
          />
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line/70 bg-paper/50 px-4 py-2 text-[11px] text-muted">
            {uploading ? (
              <span className="inline-flex items-center gap-1.5 font-medium text-signal">
                <Loader2 size={12} className="animate-spin" />
                {uploadProgress && uploadProgress.total > 1
                  ? `正在上传图片（${uploadProgress.current}/${uploadProgress.total}）…，可继续编辑正文，完成后自动替换占位`
                  : '正在上传图片…，可继续编辑正文，完成后自动替换占位'}
              </span>
            ) : (
              <span>{dragging ? '松开鼠标即可上传图片并插入正文' : `支持粘贴截图或拖拽上传图片（最多 ${ACTION_IMAGE_LIMIT} 张）`}</span>
            )}
          </div>
        </div>
      ) : (
        <div className="px-5 py-5 text-[15px] leading-[1.85] text-ink">
          {trimmedMarkdown ? (
            <MarkdownContent markdown={markdown} images={previewImages} localImageUrls={localImageUrls} privateMedia />
          ) : (
            <p className="py-4 text-sm text-muted">暂无正文，切换到「编辑」开始记录。</p>
          )}
        </div>
      )}

      {(titleEmpty || overLimit || imageOverLimit || imageError) && (
        <div className="grid gap-1 border-t border-line/70 bg-paper/60 px-4 py-2.5 text-xs text-coral">
          {titleEmpty && <p>请填写行动标题后再保存</p>}
          {overLimit && <p>已超出 {ACTION_CONTENT_LIMIT} 字上限（超出 {count - ACTION_CONTENT_LIMIT} 字），请精简后再保存</p>}
          {imageOverLimit && <p>行动配图最多支持 {ACTION_IMAGE_LIMIT} 张（当前引用 {referencedAssetUuids.length} 张），请移除多余图片后再保存</p>}
          {imageError && <p>{imageError}</p>}
        </div>
      )}
    </section>
  )
}
