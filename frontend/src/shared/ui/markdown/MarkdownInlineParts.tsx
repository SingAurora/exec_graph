import {
  AlertTriangle,
  Footprints,
  Image as ImageIcon,
  ImageOff,
  Info,
  Lightbulb,
  Link2,
  OctagonAlert,
  Sparkles,
} from 'lucide-react'
import { useEffect, useState, type ComponentPropsWithoutRef, type ReactNode } from 'react'
import { readAuthToken } from '../../api/auth-token'
import { getBlob } from '../../api/client'
import type { InlineCitationRef, InlineCitationStance } from '../../lib/inline-citations'
import type { CalloutKind } from '../../lib/markdown-directives'
import { isInternalMediaUrl, toMediaOriginalUrl, toMediaPreviewUrl } from '../../lib/media-url'
import { Tooltip } from '../tooltip/Tooltip'

const CITATION_STANCE_META: Record<InlineCitationStance, { label: string; cls: string }> = {
  adopt: { label: '认可', cls: 'border-adopt/30 bg-adopt/10 text-adopt' },
  doubt: { label: '质疑', cls: 'border-warning/30 bg-warning/10 text-warning' },
  reject: { label: '反对', cls: 'border-coral/30 bg-coral/10 text-coral' },
}

const CALLOUT_META: Record<CalloutKind, { label: string; icon: ReactNode }> = {
  note: { label: '说明', icon: <Info size={14} /> },
  tip: { label: '提示', icon: <Lightbulb size={14} /> },
  important: { label: '重要', icon: <Sparkles size={14} /> },
  warning: { label: '注意', icon: <AlertTriangle size={14} /> },
  caution: { label: '警示', icon: <OctagonAlert size={14} /> },
}

export function InlineCitationBadge({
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
  const previewSrc = src && isInternalMediaUrl(src) ? toMediaPreviewUrl(src) : src
  const originalSrc = src && isInternalMediaUrl(src) ? toMediaOriginalUrl(src) : src
  const [status, setStatus] = useState<'loading' | 'loaded' | 'error'>('loading')
  const [authBlobUrl, setAuthBlobUrl] = useState<string>()
  const [needAuthFetch, setNeedAuthFetch] = useState(
    () => Boolean(privateMedia && isInternalMediaUrl(previewSrc) && !localUrl && readAuthToken()),
  )

  useEffect(() => {
    if (!needAuthFetch || localUrl || !isInternalMediaUrl(previewSrc)) return
    let cancelled = false
    let createdUrl: string | undefined
    void getBlob(previewSrc)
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
  }, [needAuthFetch, localUrl, previewSrc])

  if (status === 'error') {
    return (
      <span className="record-document-figure record-document-figure-error" title={`图片无法加载：${alt || src || '未知地址'}`}>
        <ImageOff size={20} />
        <span className="record-document-error-hint">链接可能失效或被网站限制</span>
      </span>
    )
  }

  const effectiveSrc = localUrl ?? authBlobUrl ?? (needAuthFetch ? undefined : previewSrc)
  const figureClass = [
    'record-document-figure',
    status === 'loading' ? 'record-document-figure-loading' : '',
    !allowPreview ? 'record-document-figure-static' : '',
  ].filter(Boolean).join(' ')

  const handleImageError = () => {
    if (!localUrl && !authBlobUrl && isInternalMediaUrl(previewSrc) && !needAuthFetch && readAuthToken()) {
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
            data-origin-url={isInternalMediaUrl(originalSrc) ? originalSrc : undefined}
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
export function MarkdownImage({ src, alt, title, onOpen, showCaption, allowPreview, localUrl, privateMedia }: {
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
export function MarkdownTable({ children }: ComponentPropsWithoutRef<'table'>) {
  return (
    <div className="record-markdown-table">
      <table>{children}</table>
    </div>
  )
}

/** Renders standard blockquotes or GitHub-style semantic callouts when `data-callout` is set. */
export function MarkdownBlockquote({
  children,
  'data-callout': callout,
  node: _node,
  ...rest
}: ComponentPropsWithoutRef<'blockquote'> & { 'data-callout'?: CalloutKind; node?: unknown }) {
  void _node
  if (callout && callout in CALLOUT_META) {
    const meta = CALLOUT_META[callout]
    return (
      <blockquote {...rest} data-callout={callout} className="record-markdown-callout">
        <div className="record-markdown-callout-title">
          {meta.icon}
          <span>{meta.label}</span>
        </div>
        <div className="record-markdown-callout-body">{children}</div>
      </blockquote>
    )
  }
  return (
    <blockquote {...rest}>{children}</blockquote>
  )
}
