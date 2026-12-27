import { Check, Copy, GitBranch, LayoutPanelTop } from 'lucide-react'
import { isValidElement, useEffect, useRef, useState, type ComponentPropsWithoutRef, type ReactNode } from 'react'
import { HtmlWidgetBlock } from './HtmlWidgetBlock'
import { MermaidBlock } from './MermaidBlock'

function extractText(node: ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  if (Array.isArray(node)) return node.map(extractText).join('')
  if (isValidElement<{ children?: ReactNode }>(node)) return extractText(node.props.children)
  return ''
}

function extractFencedCode(children: ReactNode): { lang: string; code: string } | null {
  if (!isValidElement<{ className?: string; children?: ReactNode }>(children)) return null
  const className = children.props.className ?? ''
  const match = /language-([^\s]+)/.exec(className)
  const lang = match ? match[1].toLowerCase() : ''
  const code = extractText(children.props.children).replace(/\n$/, '')
  return { lang, code }
}

/** Renders fenced code blocks with copy button, or delegates `mermaid` / `html-widget` to dedicated renderers. */
export function MarkdownPre({
  children,
  compact = false,
  privateMedia = false,
  node: _node,
  ...rest
}: ComponentPropsWithoutRef<'pre'> & { compact?: boolean; privateMedia?: boolean; node?: unknown }) {
  void _node
  const [copied, setCopied] = useState(false)
  const timerRef = useRef<number | null>(null)

  useEffect(() => () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current)
      timerRef.current = null
    }
  }, [])

  const parsed = extractFencedCode(children)
  if (parsed?.lang === 'mermaid') {
    if (compact) {
      return (
        <div className="my-2 inline-flex items-center gap-1.5 rounded-md border border-line bg-soft px-2.5 py-1 text-xs text-muted">
          <GitBranch size={12} />
          <span>Mermaid 图示</span>
        </div>
      )
    }
    return (
      <MermaidBlock code={parsed.code} />
    )
  }

  if (parsed?.lang === 'html-widget') {
    if (compact) {
      return (
        <div className="my-2 inline-flex items-center gap-1.5 rounded-md border border-line bg-soft px-2.5 py-1 text-xs text-muted">
          <LayoutPanelTop size={12} />
          <span>交互视图卡片</span>
        </div>
      )
    }
    return (
      <HtmlWidgetBlock code={parsed.code} privateMedia={privateMedia} />
    )
  }

  const rawCode = parsed?.code ?? extractText(children).replace(/\n$/, '')
  const langLabel = parsed?.lang || ''

  const handleCopy = async () => {
    if (!rawCode || typeof navigator === 'undefined' || !navigator.clipboard) return
    try {
      await navigator.clipboard.writeText(rawCode)
      setCopied(true)
      if (timerRef.current !== null) window.clearTimeout(timerRef.current)
      timerRef.current = window.setTimeout(() => {
        setCopied(false)
        timerRef.current = null
      }, 1800)
    } catch {
      // Clipboard unavailable in restricted contexts
    }
  }

  if (compact) {
    return (
      <pre {...rest}>{children}</pre>
    )
  }

  return (
    <div className="record-markdown-code" data-code-block="true">
      <div className="record-markdown-code-bar">
        <span className="font-mono text-[11px] uppercase tracking-wide text-muted">{langLabel || 'code'}</span>
        <button
          type="button"
          className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium text-muted transition hover:bg-paper hover:text-ink"
          onClick={() => { void handleCopy() }}
        >
          {copied ? <Check size={12} className="text-adopt" /> : <Copy size={12} />}
          <span>{copied ? '已复制' : '复制'}</span>
        </button>
      </div>
      <pre {...rest}>{children}</pre>
    </div>
  )
}
