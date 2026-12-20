import { describe, expect, test } from 'bun:test'
import { fromMarkdown } from 'mdast-util-from-markdown'
import { remarkInlineCitations } from './inline-citations.ts'

function collectSupCodes(tree) {
  const codes = []
  function walk(node) {
    if (node.type === 'inlineCitation') {
      codes.push(node.data.hProperties['data-citation-code'])
    }
    if (Array.isArray(node.children)) {
      node.children.forEach(walk)
    }
  }
  walk(tree)
  return codes
}

describe('remarkInlineCitations', () => {
  const refs = {
    X1: { code: 'X1', kind: 'action', title: '风起地雨天风车观测', targetId: 'ref-X1' },
    X2: { code: 'X2', kind: 'action', title: '斜坡角色脚部贴合实测', targetId: 'ref-X2' },
    Y1: { code: 'Y1', kind: 'citation', title: '开放世界环境联动设计', targetId: 'ref-Y1' },
  }

  test('converts valid [X1] and [Y1] markers including grouped brackets into superscript nodes', () => {
    const tree = fromMarkdown('雨天风车转速明显加快[X1]，并与地形细节呼应[X2, Y1]。')
    remarkInlineCitations({ refs })(tree)
    expect(collectSupCodes(tree)).toEqual(['X1', 'X2', 'Y1'])
  })

  test('ignores out-of-range markers, code spans, fenced code blocks, and links', () => {
    const md = [
      '未命中编号[X9]和普通方括号[注]应原样保留，行内代码 `[X1]` 不应转换，[链接[Y1]](https://example.com) 不应转换。',
      '',
      '```ts',
      'const arr = [X1, Y1]',
      '```',
    ].join('\n')
    const tree = fromMarkdown(md)
    remarkInlineCitations({ refs })(tree)
    expect(collectSupCodes(tree)).toEqual([])
  })
})
