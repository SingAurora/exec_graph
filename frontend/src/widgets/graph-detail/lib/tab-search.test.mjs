import { describe, expect, test } from 'bun:test'
import {
  clearGraphTabSearch,
  createGraphTabSearchState,
  submitGraphTabSearch,
  updateGraphTabDraft,
} from './tab-search.ts'

describe('graph detail per-tab search state', () => {
  test('isolates drafts and submitted keywords across expressions, citations, and facts tabs', () => {
    let state = createGraphTabSearchState()
    expect(state).toEqual({
      drafts: { expressions: '', citations: '', facts: '' },
      submitted: { expressions: '', citations: '', facts: '' },
    })

    // 在「表达」输入并提交后，「引用」和「行动」保持空词，互不干扰。
    state = updateGraphTabDraft(state, 'expressions', '  番茄面  ')
    state = submitGraphTabSearch(state, 'expressions')
    expect(state.drafts.expressions).toBe('  番茄面  ')
    expect(state.submitted).toEqual({ expressions: '番茄面', citations: '', facts: '' })
    expect(state.drafts.facts).toBe('')
    expect(state.drafts.citations).toBe('')

    // 在「行动」单独检索后，不影响已保留的「表达」过滤；清空「行动」也不波及「表达」。
    state = updateGraphTabDraft(state, 'facts', '节点2')
    state = submitGraphTabSearch(state, 'facts')
    expect(state.submitted).toEqual({ expressions: '番茄面', citations: '', facts: '节点2' })

    state = clearGraphTabSearch(state, 'facts')
    expect(state.drafts.facts).toBe('')
    expect(state.submitted.facts).toBe('')
    expect(state.submitted.expressions).toBe('番茄面')
    expect(state.drafts.expressions).toBe('  番茄面  ')
  })
})
