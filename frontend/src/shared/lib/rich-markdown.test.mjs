import { describe, expect, test } from 'bun:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MarkdownContent } from '../ui/MarkdownContent.tsx'
import { getMarkdownSummary } from './markdownSummary.ts'
import { buildHtmlWidgetSrcDoc, DEFAULT_LIGHT_WIDGET_THEME, extractWidgetInternalMediaUrls, rewriteWidgetMediaUrls } from './html-widget.ts'

describe('AI-native markdown rich blocks', () => {
  test('renders callouts, details blocks, KaTeX math, mermaid container, html-widget sandbox, and copyable code blocks', () => {
    const md = [
      '> [!TIP]',
      '> 优先看实测数据',
      '',
      ':::details 展开查看完整对照表',
      '第一行说明',
      '',
      '- 条目一',
      ':::',
      '',
      '行内公式 $E = mc^2$ 与块级公式：',
      '',
      '$$',
      'a^2 + b^2 = c^2',
      '$$',
      '',
      '```mermaid',
      'mindmap',
      '  root((引序))',
      '    观点',
      '    行动',
      '```',
      '',
      '```html-widget',
      '<div class="card">对比面板</div>',
      '```',
      '',
      '```ts',
      'const x = 1',
      '```',
    ].join('\n')

    const html = renderToStaticMarkup(createElement(MarkdownContent, { markdown: md }))
    expect(html).toContain('data-callout="tip"')
    expect(html).toContain('提示')
    expect(html).toContain('优先看实测数据')
    expect(html).toContain('data-md-details="true"')
    expect(html).toContain('展开查看完整对照表')
    expect(html).toContain('katex')
    expect(html).toContain('data-mermaid-block="true"')
    expect(html).toContain('data-html-widget="true"')
    expect(html).toContain('sandbox="allow-scripts"')
    expect(html).not.toContain('allow-same-origin')
    expect(html).toContain('data-code-block="true"')
    expect(html).toContain('复制')

    // Summary must strip mermaid / html-widget source and callout/details markers cleanly
    const summary = getMarkdownSummary(md)
    expect(summary).toContain('优先看实测数据')
    expect(summary).toContain('展开查看完整对照表')
    expect(summary).not.toContain('mindmap')
    expect(summary).not.toContain('<div class="card">')
    expect(summary).not.toContain('[!TIP]')
  })

  test('rewrites internal media URLs and enforces strict CSP in html-widget srcDoc', () => {
    const raw = '<img src="/api/commands/media/file?assetUuid=11111111-1111-4111-8111-111111111111" alt="图" />'
    expect(extractWidgetInternalMediaUrls(raw)).toEqual([
      '/api/commands/media/file?assetUuid=11111111-1111-4111-8111-111111111111',
    ])
    expect(rewriteWidgetMediaUrls(raw, 'https://exec-graph.example')).toContain(
      'https://exec-graph.example/api/commands/media/file?assetUuid=11111111-1111-4111-8111-111111111111&variant=preview',
    )

    const doc = buildHtmlWidgetSrcDoc({
      code: raw,
      token: 'tok-1',
      theme: DEFAULT_LIGHT_WIDGET_THEME,
      mediaOrigin: 'https://exec-graph.example',
    })
    expect(doc).toContain("connect-src 'none'")
    expect(doc).toContain('img-src data: blob: https://exec-graph.example/api/commands/media/file')
    expect(doc).toContain('--signal: #1d4ed8')
    expect(doc).toContain('exec-graph-widget-height')
  })
})
