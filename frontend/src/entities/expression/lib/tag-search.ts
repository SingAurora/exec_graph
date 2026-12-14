import type { TagSummaryView } from '../model/types'

export type ParsedExpressionSearch = {
  /** keyword 普通正文搜索；tag-typing 正在输入 #标签；tag-chip 已锁定标签胶囊 */
  mode: 'keyword' | 'tag-typing' | 'tag-chip'
  /** 已选精确标签（命中时精确过滤） */
  exactTag: string
  /** 正在输入 #前缀 时的模糊标签词 */
  tagPrefix: string
  /** 正文/标题搜索关键词 */
  keyword: string
  /** 非 null 表示应当展示并过滤标签联想下拉（'' 表示列出全部标签） */
  suggestQuery: string | null
}

/** 解析观点搜索框输入：识别开头的 `#标签` 语法，并与普通标题/正文关键词分离。 */
export function parseExpressionSearchInput(rawInput: string, activeTag: string): ParsedExpressionSearch {
  const locked = activeTag.trim()
  if (locked) {
    return {
      mode: 'tag-chip',
      exactTag: locked,
      tagPrefix: '',
      keyword: rawInput.trim(),
      suggestQuery: null,
    }
  }

  const trimmedStart = rawInput.trimStart()
  if (!trimmedStart.startsWith('#')) {
    return {
      mode: 'keyword',
      exactTag: '',
      tagPrefix: '',
      keyword: trimmedStart.trim(),
      suggestQuery: null,
    }
  }

  const afterHash = trimmedStart.slice(1)
  const spaceIndex = afterHash.search(/\s/)
  if (spaceIndex === -1) {
    const prefix = afterHash.trim()
    return {
      mode: 'tag-typing',
      exactTag: '',
      tagPrefix: prefix,
      keyword: '',
      suggestQuery: prefix,
    }
  }

  const tagToken = afterHash.slice(0, spaceIndex).trim()
  const restKeyword = afterHash.slice(spaceIndex + 1).trim()
  return {
    mode: 'tag-typing',
    exactTag: '',
    tagPrefix: tagToken,
    keyword: restKeyword,
    suggestQuery: null,
  }
}

/** 根据 `#` 后输入词过滤并排序私有标签联想项：前缀命中优先，其次保留包含命中项。 */
export function filterTagSuggestions(items: readonly TagSummaryView[], query: string): TagSummaryView[] {
  const q = query.trim().toLowerCase()
  if (!q) return [...items]
  const prefixMatches: TagSummaryView[] = []
  const partialMatches: TagSummaryView[] = []
  for (const item of items) {
    const lower = item.tag.toLowerCase()
    if (lower.startsWith(q)) prefixMatches.push(item)
    else if (lower.includes(q)) partialMatches.push(item)
  }
  return [...prefixMatches, ...partialMatches]
}
