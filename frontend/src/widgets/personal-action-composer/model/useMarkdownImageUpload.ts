import { useEffect, useRef, useState, type RefObject } from 'react'
import { retainImages, uploadImage } from '../../../features/media-upload/api/media'
import {
  compressImageFile,
  formatMegabytes,
  imageCompressionThreshold,
  imageUploadLimits,
} from '../../../shared/lib/image'
import type { PostImage } from '../../../shared/model/content'
import {
  countUploadingImagePlaceholders,
  defaultActionImageAlt,
  extractReferencedAssetUuids,
  insertUploadingImagePlaceholders,
  removeUploadingImagePlaceholder,
  replaceUploadingImagePlaceholder,
  type ActionComposerDraft,
  type MarkdownFormatResult,
} from '../../../entities/personal-action/lib/action-markdown'

export function collectClipboardImages(dataTransfer: DataTransfer | null): File[] {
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

export function retainUsedDraftImages(markdown: string, draftImages: PostImage[]): PostImage[] | undefined {
  if (draftImages.length === 0) return undefined
  const referenced = new Set(extractReferencedAssetUuids(markdown))
  const kept = draftImages.filter((image) => image.assetUuid && referenced.has(image.assetUuid.toLowerCase()))
  return kept.length > 0 ? kept : undefined
}

type UseMarkdownImageUploadOptions = {
  ready: boolean
  publishing: boolean
  imageLimit: number
  textareaRef: RefObject<HTMLTextAreaElement | null>
  latestDraftRef: RefObject<ActionComposerDraft>
  draftImages: PostImage[]
  commitDraft: (nextMarkdown: string, candidateDraftImages?: PostImage[]) => void
  applyEditResult: (
    element: HTMLTextAreaElement | null,
    result: MarkdownFormatResult,
    candidateDraftImages?: PostImage[],
  ) => void
}

/** 行动编辑器的图片上传队列、占位锚点无打断替换、本地 Blob 预览与草稿配图续期。 */
export function useMarkdownImageUpload({
  ready,
  publishing,
  imageLimit,
  textareaRef,
  latestDraftRef,
  draftImages,
  commitDraft,
  applyEditResult,
}: UseMarkdownImageUploadOptions) {
  const [uploading, setUploading] = useState(false)
  const [uploadProgress, setUploadProgress] = useState<{ current: number; total: number } | null>(null)
  const [imageError, setImageError] = useState('')
  const [localImageUrls, setLocalImageUrls] = useState<Record<string, string>>({})
  const localUrlsRef = useRef<string[]>([])
  const uploadTokenSeqRef = useRef(0)

  useEffect(() => () => {
    for (const url of localUrlsRef.current) {
      URL.revokeObjectURL(url)
    }
    localUrlsRef.current = []
  }, [])

  const draftImageSignature = draftImages
    .map((image) => image.assetUuid ?? '')
    .filter(Boolean)
    .join(',')

  useEffect(() => {
    if (!ready || !draftImageSignature) return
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
  }, [draftImageSignature, ready])

  const uploadImageFiles = async (files: File[]) => {
    if (!ready || publishing || uploading || files.length === 0) return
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

  return {
    uploading,
    uploadProgress,
    imageError,
    localImageUrls,
    uploadImageFiles,
  }
}
