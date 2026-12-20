import { Dialog } from 'radix-ui'
import { Image as ImageIcon, ImageOff } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type ComponentPropsWithoutRef } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { readAuthToken } from '../api/auth-token'
import { getBlob } from '../api/client'
import { remarkDocumentImages, resolveAssetImageUrls } from '../lib/document-images'
import type { PostImage } from '../model/content'
import { ImagePreview } from './ImagePreview'

function isInternalMediaUrl(url?: string): url is string {
  return Boolean(url && url.startsWith('/api/commands/media/file?'))
}

function MarkdownImageInner({ src, alt, title, onOpen, showCaption, allowPreview, localUrl, privateMedia }: {
  src?: string
  alt?: string
  title?: string
  onOpen: (image: HTMLImageElement) => void
  showCaption: boolean
  allowPreview: boolean
  localUrl?: string
  privateMedia: boolean
}) {
  const [status, setStatus] = useState<'loading' | 'loaded' | 'error'>('loading')
  const [authBlobUrl, setAuthBlobUrl] = useState<string>()
  const [needAuthFetch, setNeedAuthFetch] = useState(
    () => Boolean(privateMedia && isInternalMediaUrl(src) && !localUrl && readAuthToken()),
  )

  useEffect(() => {
    if (!needAuthFetch || localUrl || !isInternalMediaUrl(src)) return
    let cancelled = false
    let createdUrl: string | undefined
    void getBlob(src)
      .then((blob) => {
        if (cancelled) return
        createdUrl = URL.createObjectURL(blob)
        setAuthBlobUrl(createdUrl)
      })
      .catch(() => {
        if (!cancelled) setStatus('error')
      })
    return () => {
      cancelled = true
      if (createdUrl) URL.revokeObjectURL(createdUrl)
    }
  }, [needAuthFetch, localUrl, src])

  if (status === 'error') {
    return (
      <span className="record-document-figure record-document-figure-error" title={`图片无法加载：${alt || src || '未知地址'}`}>
        <ImageOff size={20} />
        <span className="record-document-error-hint">链接可能失效或被网站限制</span>
      </span>
    )
  }

  const effectiveSrc = localUrl ?? authBlobUrl ?? (needAuthFetch ? undefined : src)
  const figureClass = [
    'record-document-figure',
    status === 'loading' ? 'record-document-figure-loading' : '',
    !allowPreview ? 'record-document-figure-static' : '',
  ].filter(Boolean).join(' ')

  const handleImageError = () => {
    if (!localUrl && !authBlobUrl && isInternalMediaUrl(src) && !needAuthFetch && readAuthToken()) {
      setNeedAuthFetch(true)
      return
    }
    setStatus('error')
  }

  return (
    <span className={figureClass}>
      <span className="record-document-media">
        {status === 'loading' && (
          <span className="record-document-loading motion-safe:animate-pulse">
            <ImageIcon size={22} strokeWidth={1.6} />
          </span>
        )}
        {effectiveSrc && (
          <img
            src={effectiveSrc}
            alt={alt ?? ''}
            title={allowPreview ? (title ?? `查看图片：${alt || '文档图片'}`) : title}
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            tabIndex={allowPreview ? 0 : undefined}
            onLoad={() => setStatus('loaded')}
            onError={handleImageError}
            onClick={allowPreview ? (event) => { event.preventDefault(); event.stopPropagation(); onOpen(event.currentTarget) } : undefined}
            onKeyDown={allowPreview ? (event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); event.stopPropagation(); onOpen(event.currentTarget) } } : undefined}
          />
        )}
      </span>
      {showCaption && alt && <span className="record-document-caption">{alt}</span>}
    </span>
  )
}

/** Reads text and full-ratio images in document order, with a shared image preview. */
function MarkdownImage({ src, alt, title, onOpen, showCaption, allowPreview, localUrl, privateMedia }: {
  src?: string
  alt?: string
  title?: string
  onOpen: (image: HTMLImageElement) => void
  showCaption: boolean
  allowPreview: boolean
  localUrl?: string
  privateMedia: boolean
}) {
  return (
    <MarkdownImageInner
      key={`${src ?? ''}|${localUrl ?? ''}|${privateMedia ? 'private' : 'public'}`}
      src={src}
      alt={alt}
      title={title}
      onOpen={onOpen}
      showCaption={showCaption}
      allowPreview={allowPreview}
      localUrl={localUrl}
      privateMedia={privateMedia}
    />
  )
}

/** Wraps Markdown tables in a scrollable container so wide tables do not stretch narrow cards. */
function MarkdownTable({ children }: ComponentPropsWithoutRef<'table'>) {
  return (
    <div className="record-markdown-table">
      <table>{children}</table>
    </div>
  )
}

export function MarkdownContent({
  markdown,
  images = [],
  localImageUrls,
  privateMedia = false,
  showImageCaptions = true,
  allowLinks = true,
  allowImagePreview = true,
  imageVariant = 'document',
  className = '',
}: {
  markdown: string
  images?: PostImage[]
  localImageUrls?: Record<string, string>
  privateMedia?: boolean
  showImageCaptions?: boolean
  allowLinks?: boolean
  allowImagePreview?: boolean
  imageVariant?: 'document' | 'profile' | 'compact'
  className?: string
}) {
  const document = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLImageElement | null>(null)
  const [preview, setPreview] = useState<{ images: PostImage[]; index: number } | null>(null)

  const source = resolveAssetImageUrls(markdown, images)
  const openImage = useCallback((image: HTMLImageElement) => {
    const elements = Array.from(document.current?.querySelectorAll('img') ?? [])
    const index = elements.indexOf(image)
    if (index < 0) return
    trigger.current = image
    setPreview({ images: elements.map((element) => ({ url: element.currentSrc || element.src, alt: element.alt })), index })
  }, [])

  const renderImage = useCallback(({ src, alt, title }: ComponentPropsWithoutRef<'img'>) => (
    <MarkdownImage
      src={src}
      alt={alt}
      title={title}
      onOpen={openImage}
      showCaption={showImageCaptions}
      allowPreview={allowImagePreview}
      localUrl={src ? localImageUrls?.[src] : undefined}
      privateMedia={privateMedia}
    />
  ), [openImage, showImageCaptions, allowImagePreview, localImageUrls, privateMedia])

  const content = (
    <div className={`record-markdown record-markdown-${imageVariant} ${className}`.trim()} ref={document}>
      <ReactMarkdown remarkPlugins={[remarkGfm, [remarkDocumentImages, { images }]]} disallowedElements={allowLinks ? undefined : ['a']} unwrapDisallowed components={{ img: renderImage, table: MarkdownTable }}>{source}</ReactMarkdown>
    </div>
  )

  if (!allowImagePreview) {
    return (
      content
    )
  }

  return (
    <Dialog.Root open={preview !== null} onOpenChange={(open) => { if (!open) setPreview(null) }}>
      {content}
      <ImagePreview images={preview?.images ?? []} selectedIndex={preview?.index ?? null}
        onSelectImage={(index) => setPreview((current) => current ? { ...current, index } : null)}
        onCloseAutoFocus={(event) => { event.preventDefault(); trigger.current?.focus({ preventScroll: true }) }} />
    </Dialog.Root>
  )
}
