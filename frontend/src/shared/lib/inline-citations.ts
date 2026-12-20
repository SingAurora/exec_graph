import type { Nodes, PhrasingContent, Root } from 'mdast'

export type InlineCitationKind = 'action' | 'citation'

export type InlineCitationStance = 'adopt' | 'doubt' | 'reject'

/** 正文行内角标（如 [X1]、[Y1]）对应的参考条目元数据。 */
export type InlineCitationRef = {
  code: string
  kind: InlineCitationKind
  title: string
  summary?: string
  authorName?: string
  stance?: InlineCitationStance
  targetId: string
}

const SKIP_CONTAINER_TYPES = new Set([
  'code',
  'inlineCode',
  'link',
  'linkReference',
  'definition',
  'image',
  'imageReference',
  'html',
])

// 支持单个 [X1]、[Y2] 以及连续分组 [X1, X2]、[X1、Y1]，仅在全部编号均命中 refs 时转换为上标。
const CITATION_BRACKET_RE = /\[([XY][1-9]\d*(?:\s*[,，、]\s*[XY][1-9]\d*)*)\]/g

type SupNode = {
  type: 'inlineCitation'
  data: {
    hName: 'sup'
    hProperties: {
      'data-citation-code': string
    }
  }
  children: [{ type: 'text'; value: string }]
}

/** 将正文中的 [X1] / [Y1] 论文式引用标记转为自定义 sup 节点，代码块与未命中项原样保留。 */
export function remarkInlineCitations({ refs }: { refs?: Record<string, InlineCitationRef> }) {
  return (tree: Root) => {
    if (!refs || Object.keys(refs).length === 0) return

    function transformChildren(children: Nodes[]): Nodes[] {
      const next: Nodes[] = []
      for (const child of children) {
        if (child.type === 'text') {
          const split = splitTextWithCitations(child.value, refs!)
          next.push(...split)
          continue
        }
        if (!SKIP_CONTAINER_TYPES.has(child.type) && 'children' in child && Array.isArray(child.children)) {
          child.children = transformChildren(child.children as Nodes[]) as PhrasingContent[]
        }
        next.push(child)
      }
      return next
    }

    tree.children = transformChildren(tree.children as Nodes[]) as Root['children']
  }
}

function splitTextWithCitations(value: string, refs: Record<string, InlineCitationRef>): Nodes[] {
  CITATION_BRACKET_RE.lastIndex = 0
  let lastIndex = 0
  let matchedAny = false
  const out: Nodes[] = []

  let match: RegExpExecArray | null
  while ((match = CITATION_BRACKET_RE.exec(value)) !== null) {
    const rawGroup = match[1] ?? ''
    const codes = rawGroup.split(/\s*[,，、]\s*/).filter(Boolean)
    if (codes.length === 0 || codes.some((code) => !refs[code])) {
      continue
    }
    matchedAny = true
    if (match.index > lastIndex) {
      out.push({ type: 'text', value: value.slice(lastIndex, match.index) })
    }
    for (const code of codes) {
      const sup: SupNode = {
        type: 'inlineCitation',
        data: {
          hName: 'sup',
          hProperties: {
            'data-citation-code': code,
          },
        },
        children: [{ type: 'text', value: `[${code}]` }],
      }
      out.push(sup as unknown as Nodes)
    }
    lastIndex = match.index + match[0].length
  }

  if (!matchedAny) {
    return [{ type: 'text', value }]
  }
  if (lastIndex < value.length) {
    out.push({ type: 'text', value: value.slice(lastIndex) })
  }
  return out
}
