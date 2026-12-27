import { Images } from 'lucide-react'
import { Dialog } from 'radix-ui'
import { useEffect, useMemo, useRef, useState } from 'react'
import { readAuthToken } from '../api/auth-token'
import { getBlob } from '../api/client'
import { isInternalMediaUrl, toMediaOriginalUrl, toMediaPreviewUrl } from '../lib/media-url'
import type { PostImage } from '../model/content'
import { ImagePreview } from './ImagePreview'

const thumbnailSizes = {
  small: 'size-14',
  large: 'size-36',
  cover: 'size-24',
  coverSmall: 'size-16',
}

/** Shows up to three thumbnails and previews only the clicked image without navigating away. */
export function RecordThumbnails({
  images,
  size = 'large',
  privateMedia = false,
}: {
  images: PostImage[]
  size?: keyof typeof thumbnailSizes
  privateMedia?: boolean
}) {
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null)
  const [blobUrls, setBlobUrls] = useState<Record<string, string>>({})
  const triggerRef = useRef<HTMLButtonElement>(null)

  const privateUrlsKey = useMemo(
    () => (privateMedia && readAuthToken() ? images.map((img) => img.url).filter(isInternalMediaUrl).join('\n') : ''),
    [images, privateMedia],
  )

  useEffect(() => {
    if (!privateUrlsKey) return
    const urls = Array.from(new Set(privateUrlsKey.split('\n')))
    let cancelled = false
    const created: string[] = []
    void Promise.all(
      urls.map(async (url) => {
        try {
          const blob = await getBlob(toMediaPreviewUrl(url))
          if (cancelled) return null
          const objectUrl = URL.createObjectURL(blob)
          created.push(objectUrl)
          return [url, objectUrl] as const
        } catch {
          return null
        }
      }),
    ).then((pairs) => {
      if (cancelled) return
      const next: Record<string, string> = {}
      for (const pair of pairs) {
        if (pair) next[pair[0]] = pair[1]
      }
      setBlobUrls(next)
    })
    return () => {
      cancelled = true
      for (const objectUrl of created) URL.revokeObjectURL(objectUrl)
    }
  }, [privateUrlsKey])

  if (!images.length) return null
  const isCover = size === 'cover' || size === 'coverSmall'
  const previewLimit = isCover ? 1 : 3
  const resolvedImages = privateUrlsKey
    ? images.map((img) => (isInternalMediaUrl(img.url) ? { ...img, url: blobUrls[img.url] ?? '', originalUrl: toMediaOriginalUrl(img.url) } : img))
    : images
  const selected = selectedIndex === null ? undefined : resolvedImages[selectedIndex]
  const remaining = images.length - previewLimit
  return (
    <Dialog.Root open={Boolean(selected && selected.url)} onOpenChange={(open) => { if (!open) setSelectedIndex(null) }}>
      <div className={`${isCover ? '' : 'mt-3 '}flex gap-2`}>
      {resolvedImages.slice(0, previewLimit).map((image, index) => <button type="button" className={`pointer-events-auto relative z-10 flex-none cursor-zoom-in overflow-hidden rounded-md border border-line bg-soft p-0 transition hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal ${thumbnailSizes[size]}`} key={`${images[index].url}-${index}`} title={`查看图片：${image.alt}`} onClick={(event) => { event.stopPropagation(); if (!image.url) return; triggerRef.current = event.currentTarget; setSelectedIndex(index) }}>
        {image.url && <img className="size-full object-cover" src={isInternalMediaUrl(image.url) ? toMediaPreviewUrl(image.url) : image.url} alt={image.alt} loading="lazy" />}
        {index === previewLimit - 1 && remaining > 0 && <span className="absolute bottom-1.5 right-1.5 inline-flex items-center gap-1 rounded-md bg-black/65 px-2 py-1 text-xs font-medium leading-4 tabular-nums text-white shadow-sm ring-1 ring-white/15 backdrop-blur-sm"><Images size={12} />+{remaining}</span>}
      </button>)}
      </div>
      <ImagePreview images={resolvedImages} selectedIndex={selectedIndex} onCloseAutoFocus={(event) => { event.preventDefault(); triggerRef.current?.focus({ preventScroll: true }) }} />
    </Dialog.Root>
  )
}
