import type { BlockContent, Blockquote, DefinitionContent, Paragraph, PhrasingContent, Root, Text } from 'mdast'

export type CalloutKind = 'note' | 'tip' | 'important' | 'warning' | 'caution'

const CALLOUT_HEADER_RE = /^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\](?:[ \t]*(?:\r?\n|$))/i
const DETAILS_OPEN_RE = /^:::details(?:[ \t]+(.+))?$/
const DETAILS_CLOSE_RE = /^:::$/

/** Surrounds `:::details ...` and `:::` lines outside fenced code blocks with blank lines so CommonMark parses them as standalone nodes. */
export function normalizeDetailsFences(markdown: string): string {
  const lines = markdown.replace(/\r\n?/g, '\n').split('\n')
  const out: string[] = []
  let inFence = false
  for (const line of lines) {
    const trimmed = line.trim()
    if (/^(`{3,}|~{3,})/.test(trimmed)) {
      inFence = !inFence
      out.push(line)
      continue
    }
    if (!inFence && (DETAILS_OPEN_RE.test(trimmed) || DETAILS_CLOSE_RE.test(trimmed))) {
      if (out.length > 0 && out[out.length - 1] !== '') out.push('')
      out.push(trimmed)
      out.push('')
      continue
    }
    out.push(line)
  }
  return out.join('\n')
}

type ParentLike = { children: Array<BlockContent | DefinitionContent | { type: string; children?: unknown[]; data?: Record<string, unknown> }> }

function extractParagraphPlainLine(node: BlockContent | DefinitionContent): string | null {
  if (node.type !== 'paragraph' || node.children.length === 0) return null
  let text = ''
  for (const child of node.children) {
    if (child.type === 'text' || child.type === 'inlineCode') {
      text += child.value
    } else {
      return null
    }
  }
  return text.trim()
}

/** Transforms `> [!NOTE/TIP/IMPORTANT/WARNING/CAUTION]` blockquotes and `:::details 标题 ... :::` containers safely in MDAST without raw HTML. */
export function remarkRichBlocks() {
  return (tree: Root) => {
    transformContainer(tree as unknown as ParentLike)
  }
}

function transformContainer(parent: ParentLike) {
  if (!Array.isArray(parent.children)) return

  // Pass 1: group `:::details` ... `:::` sibling blocks into native `<details><summary>` nodes.
  const grouped: ParentLike['children'] = []
  let i = 0
  while (i < parent.children.length) {
    const node = parent.children[i] as BlockContent | DefinitionContent
    const line = extractParagraphPlainLine(node)
    if (line) {
      const openMatch = DETAILS_OPEN_RE.exec(line)
      if (openMatch) {
        const closeIndex = findClosingDetailsIndex(parent.children, i + 1)
        if (closeIndex !== -1) {
          const summaryTitle = (openMatch[1] ?? '').trim() || '展开详情'
          const innerNodes = parent.children.slice(i + 1, closeIndex)
          const detailsNode = {
            type: 'detailsContainer',
            data: {
              hName: 'details',
              hProperties: { className: ['record-markdown-details'], 'data-md-details': 'true' },
            },
            children: [
              {
                type: 'detailsSummary',
                data: {
                  hName: 'summary',
                  hProperties: { className: ['record-markdown-details-summary'] },
                },
                children: [{ type: 'text', value: summaryTitle } satisfies Text],
              },
              {
                type: 'detailsBody',
                data: {
                  hName: 'div',
                  hProperties: { className: ['record-markdown-details-body'] },
                },
                children: innerNodes,
              },
            ],
          }
          transformContainer(detailsNode.children[1] as unknown as ParentLike)
          grouped.push(detailsNode)
          i = closeIndex + 1
          continue
        }
      }
    }

    if (node.type === 'blockquote') {
      applyCalloutTransform(node as Blockquote)
    }
    if ('children' in node && Array.isArray(node.children)) {
      transformContainer(node as unknown as ParentLike)
    }
    grouped.push(node)
    i++
  }

  parent.children = grouped
}

function findClosingDetailsIndex(children: ParentLike['children'], startIndex: number): number {
  let depth = 1
  for (let j = startIndex; j < children.length; j++) {
    const line = extractParagraphPlainLine(children[j] as BlockContent | DefinitionContent)
    if (!line) continue
    if (DETAILS_OPEN_RE.test(line)) {
      depth++
    } else if (DETAILS_CLOSE_RE.test(line)) {
      depth--
      if (depth === 0) return j
    }
  }
  return -1
}

function applyCalloutTransform(blockquote: Blockquote) {
  const first = blockquote.children[0]
  if (!first || first.type !== 'paragraph') return
  const firstChild = first.children[0]
  if (!firstChild || firstChild.type !== 'text') return

  const match = CALLOUT_HEADER_RE.exec(firstChild.value)
  if (!match) return

  const kind = match[1].toLowerCase() as CalloutKind
  const restText = firstChild.value.slice(match[0].length)
  if (restText) {
    firstChild.value = restText
  } else {
    first.children.shift()
    // Strip a leading hard/soft break left right after `[!TYPE]\n`
    if (first.children[0]?.type === 'break') {
      first.children.shift()
    }
    if (first.children.length === 0) {
      blockquote.children.shift()
    }
  }

  const prevData = (blockquote.data ?? {}) as Record<string, unknown>
  const prevProps = (prevData.hProperties ?? {}) as Record<string, unknown>
  blockquote.data = {
    ...prevData,
    hProperties: {
      ...prevProps,
      'data-callout': kind,
    },
  }
  // Normalize remaining phrasing children on the first paragraph if still present
  const remainingFirst = blockquote.children[0] as Paragraph | undefined
  if (remainingFirst?.type === 'paragraph' && remainingFirst.children.length > 0) {
    const head = remainingFirst.children[0] as PhrasingContent
    if (head.type === 'text' && head.value.startsWith('\n')) {
      head.value = head.value.replace(/^\r?\n/, '')
    }
  }
}
