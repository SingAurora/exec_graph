import { Code2, Eye, LayoutPanelTop } from 'lucide-react'
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { resolveBackendUrl } from '../../api/backend-origin'
import { readAuthToken } from '../../api/auth-token'
import { getBlob } from '../../api/client'
import {
  buildHtmlWidgetSrcDoc,
  DEFAULT_DARK_WIDGET_THEME,
  DEFAULT_LIGHT_WIDGET_THEME,
  extractWidgetInternalMediaUrls,
  type WidgetThemeTokens,
} from '../../lib/html-widget'
import { toMediaPreviewUrl } from '../../lib/media-url'

const MIN_WIDGET_HEIGHT = 80
const MAX_WIDGET_HEIGHT = 960

function readWidgetThemeTokens(): WidgetThemeTokens {
  if (typeof document === 'undefined' || typeof getComputedStyle === 'undefined') {
    return DEFAULT_LIGHT_WIDGET_THEME
  }
  const isDark = document.documentElement.getAttribute('data-theme') === 'dark'
  const fallback = isDark ? DEFAULT_DARK_WIDGET_THEME : DEFAULT_LIGHT_WIDGET_THEME
  const style = getComputedStyle(document.documentElement)
  const pick = (name: string, def: string) => style.getPropertyValue(name).trim() || def
  return {
    theme: isDark ? 'dark' : 'light',
    paper: pick('--paper', fallback.paper),
    surface: pick('--surface', fallback.surface),
    soft: pick('--soft', fallback.soft),
    line: pick('--line', fallback.line),
    ink: pick('--ink', fallback.ink),
    muted: pick('--muted', fallback.muted),
    copy: pick('--copy', fallback.copy),
    signal: pick('--signal', fallback.signal),
    signalDark: pick('--signal-dark', fallback.signalDark),
    signalSoft: pick('--signal-soft', fallback.signalSoft),
    adopt: pick('--adopt', fallback.adopt),
    coral: pick('--coral', fallback.coral),
    warning: pick('--warning', fallback.warning),
  }
}

function resolveMediaOrigin(): string {
  if (typeof window === 'undefined') return ''
  const resolved = resolveBackendUrl('/api/commands/media/file')
  try {
    return new URL(resolved, window.location.origin).origin
  } catch {
    return window.location.origin
  }
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '')
    reader.onerror = () => reject(new Error('read failed'))
    reader.readAsDataURL(blob)
  })
}

/** Renders an AI-authored `html-widget` inside a strict sandboxed iframe (no same-origin, no network). */
export function HtmlWidgetBlock({ code, privateMedia = false }: { code: string; privateMedia?: boolean }) {
  const token = useId()
  const iframeRef = useRef<HTMLIFrameElement | null>(null)
  const [theme, setTheme] = useState<WidgetThemeTokens>(readWidgetThemeTokens)
  const [height, setHeight] = useState<number>(220)
  const [showSource, setShowSource] = useState(false)
  const [inlineDataUrls, setInlineDataUrls] = useState<Record<string, string>>({})

  const internalUrlsKey = useMemo(
    () => (privateMedia && readAuthToken() ? extractWidgetInternalMediaUrls(code).join('\n') : ''),
    [code, privateMedia],
  )

  useEffect(() => {
    if (!internalUrlsKey) return
    const urls = internalUrlsKey.split('\n').filter(Boolean)
    let cancelled = false
    void Promise.all(
      urls.map(async (rawUrl) => {
        try {
          const blob = await getBlob(toMediaPreviewUrl(rawUrl))
          if (cancelled) return null
          const dataUrl = await blobToDataUrl(blob)
          return dataUrl ? ([rawUrl, dataUrl] as const) : null
        } catch {
          return null
        }
      }),
    ).then((entries) => {
      if (cancelled) return
      const next: Record<string, string> = {}
      for (const entry of entries) {
        if (entry) next[entry[0]] = entry[1]
      }
      setInlineDataUrls(next)
    })
    return () => {
      cancelled = true
    }
  }, [internalUrlsKey])

  useEffect(() => {
    if (typeof document === 'undefined' || typeof MutationObserver === 'undefined') return
    const observer = new MutationObserver(() => setTheme(readWidgetThemeTokens()))
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    if (typeof window === 'undefined') return
    const handleMessage = (event: MessageEvent) => {
      if (event.source !== iframeRef.current?.contentWindow) return
      const payload = event.data as { type?: string; token?: string; height?: unknown } | null
      if (!payload || payload.type !== 'exec-graph-widget-height' || payload.token !== token) return
      if (typeof payload.height !== 'number' || !Number.isFinite(payload.height)) return
      setHeight(Math.max(MIN_WIDGET_HEIGHT, Math.min(MAX_WIDGET_HEIGHT, Math.ceil(payload.height))))
    }
    window.addEventListener('message', handleMessage)
    return () => window.removeEventListener('message', handleMessage)
  }, [token])

  const srcDoc = useMemo(
    () => buildHtmlWidgetSrcDoc({
      code,
      token,
      theme,
      mediaOrigin: resolveMediaOrigin(),
      inlineDataUrls: internalUrlsKey ? inlineDataUrls : undefined,
    }),
    [code, token, theme, internalUrlsKey, inlineDataUrls],
  )

  return (
    <div className="record-markdown-rich-box" data-html-widget="true">
      <div className="record-markdown-rich-header">
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted">
          <LayoutPanelTop size={13} />
          <span>交互视图</span>
        </span>
        <button
          type="button"
          className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium text-muted transition hover:bg-soft hover:text-ink"
          onClick={() => setShowSource((v) => !v)}
        >
          {showSource ? <Eye size={12} /> : <Code2 size={12} />}
          <span>{showSource ? '返回预览' : '查看源码'}</span>
        </button>
      </div>
      {showSource ? (
        <div className="p-3">
          <pre className="!m-0 overflow-x-auto rounded bg-soft p-3 text-xs leading-relaxed"><code>{code}</code></pre>
        </div>
      ) : (
        <iframe
          ref={iframeRef}
          title="交互视图"
          sandbox="allow-scripts"
          srcDoc={srcDoc}
          className="block w-full border-0 bg-transparent"
          style={{ height: `${height}px` }}
        />
      )}
    </div>
  )
}
