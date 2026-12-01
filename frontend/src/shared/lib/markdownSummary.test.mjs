import { describe, expect, test } from 'bun:test'
import { getMarkdownSummary, getPlainMarkdownText } from './markdownSummary.ts'

describe('markdown summary rendering', () => {
  test('strips inline and block markers for plain-text biographies', () => {
    expect(getPlainMarkdownText('**粗体**\n\n# 标题\n- 列表项\n[链接](https://example.com)')).toBe('粗体\n\n标题\n\n列表项\n链接')
  })

  test('collapses summaries to one line', () => {
    expect(getMarkdownSummary('# 标题\n\n**正文** 第二行')).toBe('标题 正文 第二行')
  })
})
