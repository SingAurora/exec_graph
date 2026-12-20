import { Dialog } from 'radix-ui'
import { Footprints, Image as ImageIcon, ImageOff, Link2 } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentPropsWithoutRef } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { readAuthToken } from '../api/auth-token'
import { getBlob } from '../api/client'
import { remarkDocumentImages, resolveAssetImageUrls } from '../lib/document-images'
import { remarkInlineCitations, type InlineCitationRef, type InlineCitationStance } from '../lib/inline-citations'
import type { PostImage } from '../model/content'
import { ImagePreview } from './ImagePreview'
import { Tooltip } from './tooltip/Tooltip'

const CITATION_STANCE_META: Record<InlineCitationStance, { label: string; cls: string }> = {
  adopt: { label: '认可', cls: 'border-adopt/30 bg-adopt/10 text-adopt' },
  doubt: { label: '质疑', cls: 'border-warning/30 bg-warning/10 text-warning' },
  reject: { label: '反对', cls: 'border-coral/30 bg-coral/10 text-coral' },
}

function InlineCitationBadge({
  citation,
  onClick,
}: {
  citation: InlineCitationRef
  onClick?: (code: string, ref: InlineCitationRef) => void
}) {
  const isAction = citation.kind === 'action'
  const stanceBadge = citation.stance ? CITATION_STANCE_META[citation.stance] : undefined
  const pillCls = isAction
    ? 'border-signal/30 bg-signal-soft/80 text-signal hover:border-signal hover:bg-signal hover:text-white'
    : 'border-line bg-soft/90 text-ink/85 hover:border-signal/60 hover:bg-signal-soft/60 hover:text-signal'

  const tooltipBody = (
    <div className="grid gap-1.5 text-left">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-signal">
          {isAction ? <Footprints size={11} /> : <Link2 size={11} />}
          <span>{citation.code} · {isAction ? '行动依据' : '引用观点'}</span>
        </span>
        {stanceBadge && (
          <span className={`rounded-full border px-1.5 py-0 text-[10px] font-medium leading-4 ${stanceBadge.cls}`}>
            {stanceBadge.label}
          </span>
        )}
      </div>
      <div className="text-xs font-medium leading-5 text-ink">{citation.title}</div>
      {citation.authorName && (
        <div className="text-[11px] text-muted">作者：{citation.authorName}</div>
      )}
      {citation.summary && (
        <p className="line-clamp-3 text-[11px] leading-4 text-copy">
          {!isAction ? `理由：${citation.summary}` : citation.summary}
        </p>
      )}
      {onClick && (
        <div className="pt-0.5 text-[10px] text-muted">点击定位至下方{isAction ? '行动依据' : '引用观点'}</div>
      )}
    </div>
  )

  return (
    <sup className="mx-0.5 inline-flex align-super leading-none" data-inline-citation={citation.code}>
      <Tooltip content={tooltipBody} side="top">
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation()
            onClick?.(citation.code, citation)
          }}
          className={`inline-flex h-[17px] cursor-pointer items-center rounded border px-1 font-mono text-[10px] font-semibold leading-none transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-signal ${pillCls}`}
        >
          {citation.code}
        </button>
      </Tooltip>
    </sup>
  )
}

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
  citationRefs,
  onCitationClick,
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
  citationRefs?: Record<string, InlineCitationRef>
  onCitationClick?: (code: string, ref: InlineCitationRef) => void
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

  const renderSup = useCallback((props: ComponentPropsWithoutRef<'sup'> & { 'data-citation-code'?: string }) => {
    const code = props['data-citation-code']
    const citation = code && citationRefs ? citationRefs[code] : undefined
    if (citation) {
      return (
        <InlineCitationBadge citation={citation} onClick={onCitationClick} />
      )
    }
    return (
      <sup>{props.children}</sup>
    )
  }, [citationRefs, onCitationClick])

  const remarkPlugins = useMemo(() => {
    const plugins: NonNullable<ComponentPropsWithoutRef<typeof ReactMarkdown>['remarkPlugins']> = [
      remarkGfm,
      [remarkDocumentImages, { images }],
    ]
    if (citationRefs && Object.keys(citationRefs).length > 0) {
      plugins.push([remarkInlineCitations, { refs: citationRefs }])
    }
    return plugins
  }, [images, citationRefs])

  const content = (
    <div className={`record-markdown record-markdown-${imageVariant} ${className}`.trim()} ref={document}>
      <ReactMarkdown remarkPlugins={remarkPlugins} disallowedElements={allowLinks ? undefined : ['a']} unwrapDisallowed components={{ img: renderImage, table: MarkdownTable, sup: renderSup }}>{source}</ReactMarkdown>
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
