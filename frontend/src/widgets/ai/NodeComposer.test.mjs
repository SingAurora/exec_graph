import { describe, expect, test } from 'bun:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { NodeComposer } from './NodeComposer.tsx'

const profile = { uuid: 'me', name: '我', email: 'me@example.com', gender: 'unknown', bio: '', avatar: '', avatarAssetUuid: null, backgroundAssetUuid: null, activeDays: 0, highlights: { expressionNodeUuids: [] }, version: 1 }
const other = { uuid: 'other', graphUuid: 'graph', number: 2, version: 3, authorUuid: 'them', expressionTitle: '某条前置表达', expressionMarkdown: '前置观点内容', markdown: 'action', objectiveMarkdown: 'action', images: [], conversation: [], createdAt: '2026-10-01T12:00:00+08:00' }
const another = { uuid: 'another', graphUuid: 'graph', number: 3, version: 4, authorUuid: 'other-user', expressionTitle: '另一条表达', expressionMarkdown: '另一种观点', markdown: 'second action', objectiveMarkdown: 'second action', images: [], conversation: [], createdAt: '2026-10-02T12:00:00+08:00' }
const users = [
  { uuid: 'them', name: '林深', avatar: '', backgroundImage: '', bio: '', gender: 'unknown' },
  { uuid: 'other-user', name: '乔', avatar: '', backgroundImage: '', bio: '', gender: 'unknown' },
]

describe('direct node composer', () => {
  test('requires selecting a parent node in non-empty graphs and lists available citations', () => {
    const html = renderToStaticMarkup(createElement(NodeComposer, {
      graphUuid: 'graph', actions: [other], users, profile, onBack() {}, onConfirm: async () => true,
    }))
    expect(html).toContain('创建新节点')
    expect(html).toContain('请选择接续节点')
    expect(html).toContain('id="node-parent"')
    expect(html).toContain('林深')
    expect(html).toContain('行动')
    expect(html).toContain('引用其他人的表达')
    expect(html).toContain('每条引用都必须填写观点')
    expect(html).not.toContain('质疑或反对时必须写观点')
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>.*?发布节点<\/button>/)
    expect(html).toContain('某条前置表达')
    expect(html).not.toContain('整理行动草稿')
  })

  test('renders root creation hint without parent selector when graph is empty', () => {
    const html = renderToStaticMarkup(createElement(NodeComposer, {
      graphUuid: 'graph', actions: [], users, profile, onBack() {}, onConfirm: async () => true,
    }))
    expect(html).toContain('创建开始节点')
    expect(html).not.toContain('id="node-parent"')
  })

  test('preselects passed parent and excludes it from citation candidates', () => {
    const html = renderToStaticMarkup(createElement(NodeComposer, {
      graphUuid: 'graph', parent: other, actions: [other, another], users, profile, onBack() {}, onConfirm: async () => true,
    }))
    expect(html).toContain('接续节点 2')
    const parentSelectHtml = html.match(/id="node-parent"[\s\S]*?<\/select>/)?.[0] ?? ''
    expect(parentSelectHtml).toContain('value="other" selected=""')
    const citationSelectHtml = html.match(/title="添加引用"[\s\S]*?<\/select>/)?.[0] ?? ''
    expect(citationSelectHtml).toContain('另一条表达')
    expect(citationSelectHtml).not.toContain('某条前置表达')
  })
})
