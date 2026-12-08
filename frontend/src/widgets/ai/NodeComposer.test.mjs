import { describe, expect, test } from 'bun:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { ACTION_CONTENT_LIMIT } from '../../entities/action/model/limits.ts'
import { ActionEditor } from './ActionEditor.tsx'
import { ActionMarkdownEditor } from './ActionMarkdownEditor.tsx'
import { applyMarkdownFormat, isActionComposerDraft } from './model/action-markdown.ts'
import { NodeComposer } from './NodeComposer.tsx'

const profile = { uuid: 'me', name: '我', email: 'me@example.com', gender: 'unknown', bio: '', avatar: '', avatarAssetUuid: null, backgroundAssetUuid: null, activeDays: 0, highlights: { expressionNodeUuids: [] }, version: 1 }
const other = { uuid: 'other', graphUuid: 'graph', number: 2, version: 3, authorUuid: 'them', expressionTitle: '某条前置表达', expressionMarkdown: '前置观点内容', markdown: 'action', objectiveMarkdown: 'action', images: [], conversation: [], createdAt: '2026-10-01T12:00:00+08:00' }
const users = [
  { uuid: 'them', name: '林深', avatar: '', backgroundImage: '', bio: '', gender: 'unknown' },
]

describe('direct node composer & markdown workbench', () => {
  test('renders 4096-limit Markdown workbench with toolbar and default edit view when graph is empty', () => {
    expect(ACTION_CONTENT_LIMIT).toBe(4096)
    const html = renderToStaticMarkup(createElement(NodeComposer, {
      graphUuid: 'graph', users, profile, onBack() {}, onConfirm: async () => true,
    }))
    expect(html).toContain('创建开始节点')
    expect(html).toContain('创建新节点')
    expect(html).toContain('0/4096')
    expect(html).toContain('maxLength="4096"')
    expect(html).toContain('max-w-[860px]')
    expect(html).toContain('title="二级标题"')
    expect(html).toContain('title="加粗"')
    expect(html).toContain('title="无序列表"')
    expect(html).toContain('title="引用"')
    expect(html).toContain('title="代码"')
    expect(html).toMatch(/data-active="true"[^>]*>.*?编辑<\/button>/)
    expect(html).toContain('分栏')
    expect(html).toContain('预览')
    expect(html).not.toContain('id="node-parent"')
    expect(html).not.toContain('<select')
    expect(html).not.toContain('表达和引用都放在发布后的')
    expect(html).toMatch(/<button class="primary-button" type="submit" disabled=""[^>]*>.*?发布节点<\/button>/)
  })

  test('renders read-only parent card without dropdown selector when continuing a node', () => {
    const html = renderToStaticMarkup(createElement(NodeComposer, {
      graphUuid: 'graph', parent: other, users, profile, onBack() {}, onConfirm: async () => true,
    }))
    expect(html).toContain('接续节点 2')
    expect(html).toContain('接续自')
    expect(html).toContain('节点 2')
    expect(html).toContain('林深')
    expect(html).toContain('action')
    expect(html).toContain('0/4096')
    expect(html).not.toContain('id="node-parent"')
    expect(html).not.toContain('<select')
  })

  test('ActionMarkdownEditor renders MarkdownContent in preview and split views', () => {
    const sample = '## 实验记录\n\n- **火候**控制'
    const previewHtml = renderToStaticMarkup(createElement(ActionMarkdownEditor, {
      title: '创建新节点',
      initialMarkdown: sample,
      defaultView: 'preview',
      placeholder: '输入行动',
      submitLabel: '发布节点',
      onBack() {},
      onSubmit: async () => true,
    }))
    expect(previewHtml).toContain('<h2>实验记录</h2>')
    expect(previewHtml).toContain('<strong>火候</strong>')
    expect(previewHtml).toContain('<ul>')
    expect(previewHtml).not.toContain('<textarea')

    const splitHtml = renderToStaticMarkup(createElement(ActionMarkdownEditor, {
      title: '创建新节点',
      initialMarkdown: sample,
      defaultView: 'split',
      placeholder: '输入行动',
      submitLabel: '发布节点',
      onBack() {},
      onSubmit: async () => true,
    }))
    expect(splitHtml).toContain('max-w-[1080px]')
    expect(splitHtml).toContain('<textarea')
    expect(splitHtml).toContain('<h2>实验记录</h2>')
  })

  test('applyMarkdownFormat inserts markdown syntax and isActionComposerDraft validates payload', () => {
    expect(applyMarkdownFormat('', 0, 0, 'heading')).toEqual({
      nextValue: '## 标题',
      selectionStart: 3,
      selectionEnd: 5,
    })
    expect(applyMarkdownFormat('测试文本', 0, 2, 'bold')).toEqual({
      nextValue: '**测试**文本',
      selectionStart: 2,
      selectionEnd: 4,
    })
    expect(applyMarkdownFormat('第一步\n第二步', 0, 7, 'list')).toEqual({
      nextValue: '- 第一步\n- 第二步',
      selectionStart: 0,
      selectionEnd: 11,
    })
    expect(applyMarkdownFormat('观察结论', 0, 4, 'quote')).toEqual({
      nextValue: '> 观察结论',
      selectionStart: 2 - 2,
      selectionEnd: 6,
    })
    expect(applyMarkdownFormat('print(1)', 0, 8, 'code')).toEqual({
      nextValue: '`print(1)`',
      selectionStart: 1,
      selectionEnd: 9,
    })
    expect(applyMarkdownFormat('', 0, 0, 'code')).toEqual({
      nextValue: '```\n代码内容\n```',
      selectionStart: 4,
      selectionEnd: 8,
    })

    expect(isActionComposerDraft({ markdown: '内容' })).toBe(true)
    expect(isActionComposerDraft({})).toBe(false)
    expect(isActionComposerDraft(null)).toBe(false)
  })

  test('ActionEditor pre-fills action markdown, shows isolation note, and disables unchanged submission', () => {
    const html = renderToStaticMarkup(createElement(ActionEditor, {
      node: other,
      onBack() {},
      onConfirm: async () => true,
    }))
    expect(html).toContain('修改行动')
    expect(html).toContain('节点 2')
    expect(html).toContain('仅修改本节点的行动记录，不会改动已发布的表达或他人引用快照')
    expect(html).toContain('>action</textarea>')
    expect(html).toMatch(/<button class="primary-button" type="submit" disabled=""[^>]*>.*?保存修改<\/button>/)
  })
})
