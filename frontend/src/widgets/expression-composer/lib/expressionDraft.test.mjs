import { describe, expect, test } from 'bun:test'
import { SELF_CITATION_FIXED_OPINION } from '../../../entities/expression/model/limits.ts'
import {
  EXPRESSION_DRAFT_SCHEMA_VERSION,
  hasExpressionDraftContent,
  isExpressionCloudDraftPayload,
  mergeResolvedDraftCitations,
} from './expressionDraft.ts'

describe('expression cloud draft helpers', () => {
  test('validates schemaVersion strictly so outdated drafts trigger automatic cleanup', () => {
    const valid = {
      schemaVersion: EXPRESSION_DRAFT_SCHEMA_VERSION,
      problemUuid: 'prob-1',
      actionUuids: ['act-1'],
      citations: [{ sourceExpressionUuid: 'expr-1', stance: 'adopt', opinion: '一致' }],
      conversationUuid: 'conv-1',
      generationUuid: 'gen-1',
      chatInput: '补充一段实测',
    }
    expect(isExpressionCloudDraftPayload(valid)).toBe(true)
    expect(isExpressionCloudDraftPayload({ ...valid, schemaVersion: 999 })).toBe(false)
    expect(isExpressionCloudDraftPayload({ ...valid, schemaVersion: undefined })).toBe(false)
    expect(isExpressionCloudDraftPayload({ ...valid, citations: [{ sourceExpressionUuid: 'expr-1', stance: 'invalid' }] })).toBe(false)
  })

  test('detects meaningful draft edits relative to clean baseline', () => {
    const baseline = {
      schemaVersion: EXPRESSION_DRAFT_SCHEMA_VERSION,
      actionUuids: [],
      citations: [],
      chatInput: '',
    }
    expect(hasExpressionDraftContent({ ...baseline }, baseline)).toBe(false)
    expect(hasExpressionDraftContent({ ...baseline, chatInput: '写一半的想法' }, baseline)).toBe(true)
    expect(hasExpressionDraftContent({ ...baseline, problemUuid: 'prob-1' }, baseline)).toBe(true)
  })

  test('merges live citations, locks self-citations, and counts deleted items', () => {
    const { items, droppedCount } = mergeResolvedDraftCitations(
      [
        { sourceExpressionUuid: 'expr-self', stance: 'doubt', opinion: '旧文案' },
        { sourceExpressionUuid: 'expr-other', stance: 'doubt', opinion: '火候变量不同' },
        { sourceExpressionUuid: 'expr-deleted', stance: 'adopt', opinion: '已删' },
      ],
      [
        { uuid: 'expr-self', authorUuid: 'me', authorName: '我', title: '我的旧观点', markdown: '旧正文' },
        { uuid: 'expr-other', authorUuid: 'bob', authorName: '林深', title: '他人观点', markdown: '他人正文' },
      ],
      'me',
    )

    expect(droppedCount).toBe(1)
    expect(items).toHaveLength(2)
    expect(items[0]).toMatchObject({
      sourceExpressionUuid: 'expr-self',
      isSelf: true,
      stance: 'adopt',
      opinion: SELF_CITATION_FIXED_OPINION,
      sourceTitle: '我的旧观点',
    })
    expect(items[1]).toMatchObject({
      sourceExpressionUuid: 'expr-other',
      isSelf: false,
      stance: 'doubt',
      opinion: '火候变量不同',
      sourceTitle: '他人观点',
      sourceMarkdown: '他人正文',
    })
  })
})
