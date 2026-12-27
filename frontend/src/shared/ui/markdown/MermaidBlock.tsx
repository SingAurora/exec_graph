import { Code2, Eye, GitBranch } from 'lucide-react'
import { useEffect, useId, useState } from 'react'

function readCurrentTheme(): 'light' | 'dark' {
  if (typeof document === 'undefined') return 'light'
  return document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light'
}

function readThemeVar(name: string, fallback: string): string {
  if (typeof document === 'undefined' || typeof getComputedStyle === 'undefined') return fallback
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim()
  return value || fallback
}

/** Lazy-loads Mermaid (including mindmap/flowchart/sequence/etc.) and stays synced with light/dark theme. */
export function MermaidBlock({ code }: { code: string }) {
  const reactId = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const [theme, setTheme] = useState<'light' | 'dark'>(readCurrentTheme)
  const [svg, setSvg] = useState<string>('')
  const [error, setError] = useState<string>('')
  const [showSource, setShowSource] = useState(false)

  useEffect(() => {
    if (typeof document === 'undefined' || typeof MutationObserver === 'undefined') return
    const observer = new MutationObserver(() => setTheme(readCurrentTheme()))
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    if (typeof window === 'undefined') return
    let cancelled = false
    const renderId = `eg-mermaid-${reactId}-${Date.now()}`
    void import('mermaid')
      .then(async (mod) => {
        if (cancelled) return
        const mermaid = mod.default
        const isDark = theme === 'dark'
        mermaid.initialize({
          startOnLoad: false,
          securityLevel: 'strict',
          theme: isDark ? 'dark' : 'base',
          fontFamily: "'Noto Sans SC', 'DM Sans', sans-serif",
          themeVariables: {
            darkMode: isDark,
            background: readThemeVar('--surface', isDark ? '#141b27' : '#ffffff'),
            primaryColor: readThemeVar('--signal-soft', isDark ? '#172542' : '#e8effe'),
            primaryTextColor: readThemeVar('--ink', isDark ? '#f1f5f9' : '#0f172a'),
            primaryBorderColor: readThemeVar('--signal', isDark ? '#60a5fa' : '#1d4ed8'),
            lineColor: readThemeVar('--muted', isDark ? '#94a3b8' : '#5b677a'),
            secondaryColor: readThemeVar('--soft', isDark ? '#1e2838' : '#e7ecf2'),
            tertiaryColor: readThemeVar('--paper', isDark ? '#0b0f17' : '#f1f3f6'),
            textColor: readThemeVar('--ink', isDark ? '#f1f5f9' : '#0f172a'),
            nodeBorder: readThemeVar('--line', isDark ? '#2a364b' : '#d4dce6'),
          },
        })
        const result = await mermaid.render(renderId, code)
        if (!cancelled) {
          setSvg(result.svg)
          setError('')
        }
      })
      .catch((err: unknown) => {
        if (cancelled) return
        const msg = err instanceof Error ? err.message : '图表语法解析失败'
        setError(msg)
        setSvg('')
      })
    return () => {
      cancelled = true
      const orphan = document.getElementById(`d${renderId}`)
      orphan?.remove()
    }
  }, [code, theme, reactId])

  return (
    <div className="record-markdown-rich-box" data-mermaid-block="true">
      <div className="record-markdown-rich-header">
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted">
          <GitBranch size={13} />
          <span>Mermaid 图示</span>
        </span>
        <button
          type="button"
          className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium text-muted transition hover:bg-soft hover:text-ink"
          onClick={() => setShowSource((v) => !v)}
        >
          {showSource ? <Eye size={12} /> : <Code2 size={12} />}
          <span>{showSource ? '查看图示' : '查看源码'}</span>
        </button>
      </div>
      {showSource || error ? (
        <div className="p-3">
          {error && <div className="mb-2 text-xs text-coral">图表渲染失败，已回退为源码：{error}</div>}
          <pre className="!m-0 overflow-x-auto rounded bg-soft p-3 text-xs leading-relaxed"><code>{code}</code></pre>
        </div>
      ) : svg ? (
        <div
          className="record-markdown-mermaid-stage overflow-x-auto p-4"
          dangerouslySetInnerHTML={{ __html: svg }}
        />
      ) : (
        <div className="p-4 text-xs text-muted">正在渲染图示…</div>
      )}
    </div>
  )
}
