import { describe, expect, test } from 'bun:test'
import {
  EXPRESSION_MAX_CITATIONS,
  EXPRESSION_MAX_EVIDENCE_ACTIONS,
  SELF_CITATION_FIXED_OPINION,
} from '../../../entities/expression/model/limits.ts'
import {
  appendAdoptedAction,
  appendAdoptedCitation,
  applyGenerateStreamEvent,
  mergeAIGeneratedCitations,
  toSelectedCitation,
} from './composer-helpers.ts'

describe('expression composer helpers', () => {
  test('applyGenerateStreamEvent tracks status, tool_start and matching tool_done steps', () => {
    let state = applyGenerateStreamEvent(null, { type: 'status', label: '正在理解需求…' })
    expect(state).toEqual({ status: '正在理解需求…', steps: [] })

    state = applyGenerateStreamEvent(state, {
      type: 'tool_start',
      tool: 'search_my_actions',
      label: '检索个人行动库',
    })
    expect(state?.status).toBe('正在检索个人行动库…')
    expect(state?.steps).toHaveLength(1)
    expect(state?.steps[0]).toEqual({ tool: 'search_my_actions', label: '检索个人行动库', done: false })

    state = applyGenerateStreamEvent(state, {
      type: 'tool_done',
      tool: 'search_my_actions',
      label: '检索个人行动库',
      summary: '命中 3 条行动',
    })
    expect(state?.steps[0]).toEqual({
      tool: 'search_my_actions',
      label: '检索个人行动库',
      summary: '命中 3 条行动',
      done: true,
    })
  })

  test('mergeAIGeneratedCitations keeps self-citation locked and fills peer citation stance/opinion', () => {
    const initial = [
      toSelectedCitation({
        uuid: 'c1',
        graphUuid: 'g1',
        sourceExpressionUuid: 'e-self',
        targetExpressionUuid: 'e-cur',
        sourceAuthor: { uuid: 'me', name: '我' },
        stance: 'challenge',
        opinion: '不应覆盖',
      }, 'me'),
      toSelectedCitation({
        uuid: 'c2',
        graphUuid: 'g1',
        sourceExpressionUuid: 'e-peer',
        targetExpressionUuid: 'e-cur',
        sourceAuthor: { uuid: 'other', name: '对方' },
        stance: undefined,
        opinion: '',
      }, 'me'),
    ]

    const merged = mergeAIGeneratedCitations(initial, [
      { sourceExpressionUuid: 'e-self', stance: 'oppose', opinion: 'AI尝试改写' },
      { sourceExpressionUuid: 'e-peer', stance: 'adopt', opinion: '对方实测数据充分' },
    ])

    expect(merged[0].stance).toBe('adopt')
    expect(merged[0].opinion).toBe(SELF_CITATION_FIXED_OPINION)
    expect(merged[1].stance).toBe('adopt')
    expect(merged[1].opinion).toBe('对方实测数据充分')
  })

  test('appendAdoptedAction & appendAdoptedCitation deduplicate and enforce 10-item cap', () => {
    const actions = Array.from({ length: EXPRESSION_MAX_EVIDENCE_ACTIONS - 1 }, (_, i) => ({
      uuid: `a-${i}`,
      title: `行动 ${i}`,
      markdown: '内容',
      createdAt: '2026-12-01T00:00:00Z',
    }))
    const dup = appendAdoptedAction(actions, actions[0])
    expect(dup.added).toBe(false)
    expect(dup.next).toHaveLength(EXPRESSION_MAX_EVIDENCE_ACTIONS - 1)

    const added10 = appendAdoptedAction(actions, { uuid: 'a-last', title: '第十条', markdown: 'ok', createdAt: '' })
    expect(added10.added).toBe(true)
    expect(added10.next).toHaveLength(EXPRESSION_MAX_EVIDENCE_ACTIONS)

    const overflow = appendAdoptedAction(added10.next, { uuid: 'a-11', title: '第十一条', markdown: 'no', createdAt: '' })
    expect(overflow.added).toBe(false)
    expect(overflow.next).toHaveLength(EXPRESSION_MAX_EVIDENCE_ACTIONS)

    const cites = Array.from({ length: EXPRESSION_MAX_CITATIONS - 1 }, (_, i) => ({
      sourceExpressionUuid: `e-${i}`,
      sourceTitle: `观点 ${i}`,
      sourceSummary: '',
      sourceAuthorName: '作者',
      isSelf: false,
    }))
    const addedCite = appendAdoptedCitation(cites, {
      uuid: 'e-self-new',
      graphUuid: 'g1',
      graphTitle: '图一',
      authorUuid: 'me',
      authorName: '我',
      title: '我的旧观点',
      markdown: '正文',
      isSelf: true,
    })
    expect(addedCite.added).toBe(true)
    expect(addedCite.next[EXPRESSION_MAX_CITATIONS - 1].stance).toBe('adopt')
    expect(addedCite.next[EXPRESSION_MAX_CITATIONS - 1].opinion).toBe(SELF_CITATION_FIXED_OPINION)

    const citeOverflow = appendAdoptedCitation(addedCite.next, {
      uuid: 'e-11',
      graphUuid: 'g1',
      authorUuid: 'other',
      title: '超限',
      markdown: '',
      isSelf: false,
    })
    expect(citeOverflow.added).toBe(false)
  })
})
