import { describe, expect, it } from 'bun:test'
import { filterTagSuggestions, parseExpressionSearchInput } from './tag-search.ts'

describe('expression tag-search', () => {
  it('普通关键词输入走正文与标题搜索模式，不触发标签下拉', () => {
    expect(parseExpressionSearchInput('番茄炒蛋', '')).toEqual({
      mode: 'keyword',
      exactTag: '',
      tagPrefix: '',
      keyword: '番茄炒蛋',
      suggestQuery: null,
    })
  })

  it('输入单独 # 时进入标签模式并请求列出全部私有标签', () => {
    expect(parseExpressionSearchInput('#', '')).toEqual({
      mode: 'tag-typing',
      exactTag: '',
      tagPrefix: '',
      keyword: '',
      suggestQuery: '',
    })
  })

  it('输入 #前缀 时进入标签模式并同时输出前缀与下拉过滤词', () => {
    expect(parseExpressionSearchInput('  #火候', '')).toEqual({
      mode: 'tag-typing',
      exactTag: '',
      tagPrefix: '火候',
      keyword: '',
      suggestQuery: '火候',
    })
  })

  it('输入 #标签 后加空格和普通关键词时拆分标签前缀与正文词', () => {
    expect(parseExpressionSearchInput('#火候 番茄汤底', '')).toEqual({
      mode: 'tag-typing',
      exactTag: '',
      tagPrefix: '火候',
      keyword: '番茄汤底',
      suggestQuery: null,
    })
  })

  it('已锁定标签胶囊时走精确标签筛选并允许继续追加普通关键词', () => {
    expect(parseExpressionSearchInput('番茄汤底', '火候')).toEqual({
      mode: 'tag-chip',
      exactTag: '火候',
      tagPrefix: '',
      keyword: '番茄汤底',
      suggestQuery: null,
    })
  })

  it('标签联想过滤优先排前缀命中项，其次保留包含命中项', () => {
    const tags = [
      { tag: '控火候', count: 5 },
      { tag: '火候要点', count: 3 },
      { tag: '火候', count: 8 },
      { tag: '调味', count: 4 },
    ]
    expect(filterTagSuggestions(tags, '')).toEqual(tags)
    expect(filterTagSuggestions(tags, '火候').map((item) => item.tag)).toEqual([
      '火候要点',
      '火候',
      '控火候',
    ])
  })
})
