export type SearchableGraphTab = 'expressions' | 'citations' | 'facts'

export type GraphTabSearchState = {
  drafts: Record<SearchableGraphTab, string>
  submitted: Record<SearchableGraphTab, string>
}

const emptyQueries = (): Record<SearchableGraphTab, string> => ({
  expressions: '',
  citations: '',
  facts: '',
})

/** 初始化图详情三个列表栏目的搜索草稿与已提交关键词。 */
export function createGraphTabSearchState(): GraphTabSearchState {
  return {
    drafts: emptyQueries(),
    submitted: emptyQueries(),
  }
}

/** 仅更新当前列表栏目的搜索输入草稿，不干扰其他栏目。 */
export function updateGraphTabDraft(
  state: GraphTabSearchState,
  tab: SearchableGraphTab,
  value: string,
): GraphTabSearchState {
  return {
    ...state,
    drafts: { ...state.drafts, [tab]: value },
  }
}

/** 仅提交当前列表栏目的关键词并去除首尾空白。 */
export function submitGraphTabSearch(
  state: GraphTabSearchState,
  tab: SearchableGraphTab,
): GraphTabSearchState {
  return {
    ...state,
    submitted: { ...state.submitted, [tab]: state.drafts[tab].trim() },
  }
}

/** 仅清空当前列表栏目的输入草稿与已提交筛选。 */
export function clearGraphTabSearch(
  state: GraphTabSearchState,
  tab: SearchableGraphTab,
): GraphTabSearchState {
  return {
    drafts: { ...state.drafts, [tab]: '' },
    submitted: { ...state.submitted, [tab]: '' },
  }
}
