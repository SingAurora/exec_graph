import { fromMarkdown } from 'mdast-util-from-markdown'
import type { Nodes } from 'mdast'

const RICH_FENCE_LANGS = new Set(['mermaid', 'html-widget'])
const CALLOUT_PREFIX_RE = /^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]\s*/i

function stripRichSyntax(markdown: string): string {
  return markdown
    .replace(/\r\n?/g, '\n')
    .replace(/^:::details(?:[ \t]+(.+))?$/gm, (_m, title?: string) => (title?.trim() ? title.trim() : ''))
    .replace(/^:::$/gm, '')
}

function collectPlainText(node: Nodes): string {
  switch (node.type) {
    case 'text':
      return node.value.replace(CALLOUT_PREFIX_RE, '')
    case 'inlineCode':
      return node.value
    case 'code':
      if (node.lang && RICH_FENCE_LANGS.has(node.lang.trim().toLowerCase())) {
        return ''
      }
      return node.value
    case 'break':
      return '\n'
    case 'image':
    case 'imageReference':
    case 'definition':
    case 'html':
    case 'thematicBreak':
    case 'footnoteDefinition':
    case 'footnoteReference':
      return ''
    case 'root':
      return node.children.map(collectPlainText).filter(Boolean).join('\n\n')
    case 'list':
      return node.children.map(collectPlainText).filter(Boolean).join('\n')
    case 'tableRow':
      return node.children.map(collectPlainText).filter(Boolean).join(' ')
    default:
      return 'children' in node ? node.children.map(collectPlainText).join('') : ''
  }
}

/** 去掉 Markdown 结构标记和图片，保留纯文本；用于关闭 Markdown 渲染时的简介。 */
export function getPlainMarkdownText(markdown: string): string {
  try {
    return collectPlainText(fromMarkdown(stripRichSyntax(markdown))).replace(/\n{3,}/g, '\n\n').trim()
  } catch {
    return markdown.trim()
  }
}

/** Creates plain summary text; visual line clamping leaves the complete document intact. */
export function getMarkdownSummary(markdown: string, title?: string): string {
  const plain = getPlainMarkdownText(markdown)
  if (title?.trim() && plain.trim() === title.trim()) return ''
  return plain.replace(/\s+/g, ' ').trim()
}
