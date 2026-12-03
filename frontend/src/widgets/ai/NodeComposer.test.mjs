import { describe, expect, test } from 'bun:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { NodeComposer } from './NodeComposer.tsx'

const profile = { uuid: 'me', name: '我', email: 'me@example.com', gender: 'unknown', bio: '', avatar: '', avatarAssetUuid: null, backgroundAssetUuid: null, activeDays: 0, highlights: { expressionNodeUuids: [] }, version: 1 }
const other = { uuid: 'other', graphUuid: 'graph', number: 2, version: 3, authorUuid: 'them', expressionTitle: '他人的表达', expressionMarkdown: '他人的观点', expressionStatus: 'published', markdown: 'action', objectiveMarkdown: 'action', images: [], conversation: [], createdAt: '2026-10-01T12:00:00+08:00' }

describe('direct node composer', () => {
  test('renders direct action and citation fields without an AI action draft', () => {
    const html = renderToStaticMarkup(createElement(NodeComposer, {
      graphUuid: 'graph', actions: [other], profile, onBack() {}, onConfirm: async () => true,
    }))
    expect(html).toContain('创建新节点')
    expect(html).toContain('行动')
    expect(html).toContain('引用其他人的表达')
    expect(html).toContain('每条引用都必须填写观点')
    expect(html).not.toContain('质疑或反对时必须写观点')
    expect(html).toContain('发布节点')
    expect(html).toContain('他人的表达')
    expect(html).not.toContain('整理行动草稿')
  })
})
