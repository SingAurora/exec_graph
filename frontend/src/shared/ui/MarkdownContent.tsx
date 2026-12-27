import { Dialog } from 'radix-ui'
import { useCallback, useMemo, useRef, useState, type ComponentPropsWithoutRef } from 'react'
import ReactMarkdown from 'react-markdown'
import rehypeKatex from 'rehype-katex'
import remarkGfm from 'remark-gfm'
import remarkMath from 'remark-math'
import { remarkDocumentImages, resolveAssetImageUrls } from '../lib/document-images'
import { remarkInlineCitations, type InlineCitationRef } from '../lib/inline-citations'
import { normalizeDetailsFences, remarkRichBlocks } from '../lib/markdown-directives'
import type { PostImage } from '../model/content'
import { ImagePreview } from './ImagePreview'
import { MarkdownPre } from './markdown/MarkdownCodeBlock'
import { InlineCitationBadge, MarkdownBlockquote, MarkdownImage, MarkdownTable } from './markdown/MarkdownInlineParts'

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
  const documentRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLImageElement | null>(null)
  const [preview, setPreview] = useState<{ images: PostImage[]; index: number } | null>(null)

  const source = normalizeDetailsFences(resolveAssetImageUrls(markdown, images))
  const openImage = useCallback((image: HTMLImageElement) => {
    const elements = Array.from(documentRef.current?.querySelectorAll('img') ?? [])
    const index = elements.indexOf(image)
    if (index < 0) return
    triggerRef.current = image
    setPreview({
      images: elements.map((element) => {
        const displayUrl = element.currentSrc || element.src
        const originalUrl = element.dataset.originUrl || undefined
        return {
          url: displayUrl.startsWith('blob:') ? displayUrl : (originalUrl ?? displayUrl),
          originalUrl,
          alt: element.alt,
        }
      }),
      index,
    })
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

  const renderPre = useCallback((props: ComponentPropsWithoutRef<'pre'>) => (
    <MarkdownPre {...props} compact={imageVariant === 'compact'} privateMedia={privateMedia} />
  ), [imageVariant, privateMedia])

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
      remarkMath,
      remarkRichBlocks,
      [remarkDocumentImages, { images }],
    ]
    if (citationRefs && Object.keys(citationRefs).length > 0) {
      plugins.push([remarkInlineCitations, { refs: citationRefs }])
    }
    return plugins
  }, [images, citationRefs])

  const rehypePlugins = useMemo(() => [rehypeKatex], [])

  const content = (
    <div className={`record-markdown record-markdown-${imageVariant} ${className}`.trim()} ref={documentRef}>
      <ReactMarkdown
        remarkPlugins={remarkPlugins}
        rehypePlugins={rehypePlugins}
        disallowedElements={allowLinks ? undefined : ['a']}
        unwrapDisallowed
        components={{
          img: renderImage,
          table: MarkdownTable,
          blockquote: MarkdownBlockquote,
          pre: renderPre,
          sup: renderSup,
        }}
      >
        {source}
      </ReactMarkdown>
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
      <ImagePreview
        images={preview?.images ?? []}
        selectedIndex={preview?.index ?? null}
        onSelectImage={(index) => setPreview((current) => current ? { ...current, index } : null)}
        onCloseAutoFocus={(event) => { event.preventDefault(); triggerRef.current?.focus({ preventScroll: true }) }}
      />
    </Dialog.Root>
  )
}
