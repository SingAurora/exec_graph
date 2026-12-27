import { ChevronLeft, ChevronRight, LoaderCircle } from 'lucide-react'
import { Dialog } from 'radix-ui'
import { useEffect, useState, type ComponentPropsWithoutRef } from 'react'
import { resolveBackendUrl } from '../api/backend-origin'
import { getBlob } from '../api/client'
import { isInternalMediaUrl, toMediaOriginalUrl, toMediaPreviewUrl } from '../lib/media-url'
import type { PostImage } from '../model/content'
import { ImageDownloadButton } from './ImageDownloadButton'

type ImagePreviewProps = {
  images: PostImage[]
  selectedIndex: number | null
  onSelectImage?: (index: number) => void
  onCloseAutoFocus?: ComponentPropsWithoutRef<typeof Dialog.Content>['onCloseAutoFocus']
}

/** Shared lightbox; displays compressed preview by default with one-click original view & original download. */
export function ImagePreview({ images, selectedIndex, onSelectImage, onCloseAutoFocus }: ImagePreviewProps) {
  const selected = selectedIndex === null ? undefined : images[selectedIndex]
  const [originalTarget, setOriginalTarget] = useState<string | null>(null)
  const [privateOriginal, setPrivateOriginal] = useState<{ key: string; blobUrl: string } | null>(null)
  const [loadingOriginal, setLoadingOriginal] = useState(false)

  const selectedKey = selected ? `${selected.originalUrl ?? ''}|${selected.url}` : ''
  const rawInternalUrl = selected
    ? (isInternalMediaUrl(selected.originalUrl) ? selected.originalUrl : isInternalMediaUrl(selected.url) ? selected.url : '')
    : ''
  const wantsOriginal = Boolean(rawInternalUrl && originalTarget === selectedKey)
  const needsPrivateOriginalFetch = Boolean(wantsOriginal && selected && selected.url.startsWith('blob:') && selected.originalUrl)

  useEffect(() => {
    if (!needsPrivateOriginalFetch || !selected?.originalUrl) return
    let cancelled = false
    let objectUrl = ''
    setLoadingOriginal(true)
    void getBlob(toMediaOriginalUrl(selected.originalUrl))
      .then((blob) => {
        if (cancelled) return
        objectUrl = URL.createObjectURL(blob)
        setPrivateOriginal({ key: selectedKey, blobUrl: objectUrl })
      })
      .catch(() => {
        if (!cancelled) setOriginalTarget(null)
      })
      .finally(() => {
        if (!cancelled) setLoadingOriginal(false)
      })
    return () => {
      cancelled = true
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [needsPrivateOriginalFetch, selected?.originalUrl, selectedKey])

  if (!selected) return null
  const canNavigate = Boolean(onSelectImage && images.length > 1)

  const displaySrc = (() => {
    if (wantsOriginal) {
      if (selected.url.startsWith('blob:')) {
        if (privateOriginal?.key === selectedKey) return privateOriginal.blobUrl
        return selected.url
      }
      return resolveBackendUrl(toMediaOriginalUrl(rawInternalUrl))
    }
    if (isInternalMediaUrl(selected.url)) {
      return resolveBackendUrl(toMediaPreviewUrl(selected.url))
    }
    return resolveBackendUrl(selected.url)
  })()

  const actions = (
    <div className="flex shrink-0 items-center gap-2">
      {rawInternalUrl && (
        <button
          type="button"
          className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-md border border-line bg-paper px-2.5 text-xs font-medium text-ink transition hover:border-signal/50 hover:text-signal disabled:cursor-default disabled:opacity-70"
          disabled={wantsOriginal || loadingOriginal}
          onClick={() => setOriginalTarget(selectedKey)}
        >
          {loadingOriginal && <LoaderCircle size={13} className="animate-spin" />}
          <span>{wantsOriginal && !loadingOriginal ? '已看原图' : '查看原图'}</span>
        </button>
      )}
      <ImageDownloadButton image={selected} />
    </div>
  )

  return (
    <Dialog.Portal>
      <Dialog.Overlay className="pointer-events-auto fixed inset-0 z-40 bg-black/65" />
      <Dialog.Content className="pointer-events-auto fixed left-1/2 top-1/2 z-50 w-[min(960px,90vw)] -translate-x-1/2 -translate-y-1/2 rounded-lg bg-surface p-4 text-ink shadow-app" onClick={(event) => event.stopPropagation()} onCloseAutoFocus={onCloseAutoFocus}>
        <Dialog.Description className="sr-only">查看附图大图</Dialog.Description>
        <img src={displaySrc} alt={selected.alt} className={`${canNavigate ? 'max-h-[72vh]' : 'max-h-[78vh]'} w-full object-contain`} />
        <div className={`mt-3 ${canNavigate ? '' : 'flex items-center justify-between gap-4'}`}>
          <Dialog.Title className="text-sm font-normal leading-6 text-muted">{selected.alt}</Dialog.Title>
          {!canNavigate && actions}
        </div>
        {canNavigate && (
          <div className="mt-2 grid grid-cols-[1fr_auto_1fr] items-center gap-3">
            <div className="col-start-2 flex items-center justify-center gap-4">
              <button type="button" className="icon-button" disabled={selectedIndex === 0} title="上一张图片" onClick={() => onSelectImage?.(Math.max(0, (selectedIndex ?? 0) - 1))}><ChevronLeft size={18} /></button>
              <span className="text-xs tabular-nums text-muted">{(selectedIndex ?? 0) + 1} / {images.length}</span>
              <button type="button" className="icon-button" disabled={selectedIndex === images.length - 1} title="下一张图片" onClick={() => onSelectImage?.(Math.min(images.length - 1, (selectedIndex ?? 0) + 1))}><ChevronRight size={18} /></button>
            </div>
            <div className="col-start-3 justify-self-end">{actions}</div>
          </div>
        )}
      </Dialog.Content>
    </Dialog.Portal>
  )
}
