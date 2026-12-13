import { describe, expect, test } from 'bun:test'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { ToastProvider } from '../../shared/ui/toast/Toast.tsx'
import { ACTION_CONTENT_LIMIT, ACTION_IMAGE_LIMIT } from '../../entities/action/model/limits.ts'
import { personalActionKeys } from '../../entities/personal-action/api/personal-actions.ts'
import { ActionEditor } from './ActionEditor.tsx'
import { ActionMarkdownEditor } from './ActionMarkdownEditor.tsx'
import { PersonalActionComposer } from './PersonalActionComposer.tsx'
import {
  applyMarkdownFormat,
  applyMarkdownUrlPaste,
  countUploadingImagePlaceholders,
  defaultActionImageAlt,
  extractReferencedAssetUuids,
  insertMarkdownImages,
  insertUploadingImagePlaceholders,
  isActionComposerDraft,
  removeUploadingImagePlaceholder,
  replaceUploadingImagePlaceholder,
  resolveActionPreviewImages,
} from '../../entities/action/lib/action-markdown.ts'
import { NodeComposer } from './NodeComposer.tsx'

const imgOne = '11111111-1111-4111-8111-111111111111'
const imgTwo = '22222222-2222-4222-8222-222222222222'
const profile = { uuid: 'me', name: '我', email: 'me@example.com', gender: 'unknown', bio: '', avatar: '', avatarAssetUuid: null, backgroundAssetUuid: null, activeDays: 0, highlights: { expressionNodeUuids: [] }, version: 1 }
const other = {
  uuid: 'other',
  graphUuid: 'graph',
  number: 2,
  version: 3,
  authorUuid: 'them',
  expressionTitle: '某条前置表达',
  expressionMarkdown: '前置观点内容',
  markdown: 'action',
  objectiveMarkdown: `行动正文\n![现场证明](asset:${imgOne})`,
  images: [{ assetUuid: imgOne, url: `/api/commands/media/file?assetUuid=${imgOne}`, alt: '现场证明' }],
  conversation: [],
  createdAt: '2026-10-01T12:00:00+08:00',
}
const users = [
  { uuid: 'them', name: '林深', avatar: '', backgroundImage: '', bio: '', gender: 'unknown' },
]

describe('direct node composer & markdown workbench', () => {
  test('renders 4096-limit Markdown workbench with full toolbar groups, image upload, and no maxLength truncation', () => {
    expect(ACTION_CONTENT_LIMIT).toBe(4096)
    expect(ACTION_IMAGE_LIMIT).toBe(12)
    const html = renderToStaticMarkup(createElement(NodeComposer, {
      graphUuid: 'graph', users, profile, onBack() {}, onConfirm: async () => true,
    }))
    expect(html).toContain('起始节点')
    expect(html).toContain('创建行动')
    expect(html).toContain('0/4096')
    expect(html).not.toContain('maxLength')
    expect(html).toContain('<section class="w-full pb-12">')
    expect(html).not.toContain('max-w-[860px]')
    for (const label of [
      '二级标题',
      '加粗 (Ctrl/⌘+B)',
      '斜体 (Ctrl/⌘+I)',
      '删除线',
      '无序列表',
      '有序列表',
      '任务列表',
      '引用',
      '行内代码 (Ctrl/⌘+E)',
      '代码块',
      '链接 (Ctrl/⌘+K)',
      '上传图片（支持粘贴截图或拖拽，最多 12 张）',
      '表格',
      '分割线',
    ]) {
      expect(html).toContain(`title="${label}"`)
    }
    expect(html).toContain('type="file"')
    expect(html).toContain('title="上传行动图片"')
    expect(html).toMatch(/data-active="true"[^>]*>.*?编辑<\/button>/)
    expect(html).toContain('分栏')
    expect(html).toContain('预览')
    expect(html).not.toContain('id="node-parent"')
    expect(html).not.toContain('<select')
    expect(html).not.toContain('表达和引用都放在发布后的')
    expect(html).toMatch(/<button class="primary-button" type="submit" disabled=""[^>]*>.*?发布行动<\/button>/)
  })

  test('renders over-limit warning without truncating pasted text and disables submit', () => {
    const overText = 'a'.repeat(ACTION_CONTENT_LIMIT + 12)
    const html = renderToStaticMarkup(createElement(ActionMarkdownEditor, {
      title: '创建行动',
      initialMarkdown: overText,
      placeholder: '输入行动',
      submitLabel: '发布行动',
      onBack() {},
      onSubmit: async () => true,
    }))
    expect(html).toContain(`${ACTION_CONTENT_LIMIT + 12}/${ACTION_CONTENT_LIMIT}`)
    expect(html).toContain(`已超出 ${ACTION_CONTENT_LIMIT} 字上限（超出 12 字），请精简后再提交`)
    expect(html).toMatch(/<button class="primary-button" type="submit" disabled=""[^>]*>.*?发布行动<\/button>/)
  })

  test('renders read-only parent card without dropdown selector when continuing a node', () => {
    const html = renderToStaticMarkup(createElement(NodeComposer, {
      graphUuid: 'graph', parent: other, users, profile, onBack() {}, onConfirm: async () => true,
    }))
    expect(html).toContain('接续行动')
    expect(html).toContain('接续节点 2')
    expect(html).toContain('接续自')
    expect(html).toContain('节点 2')
    expect(html).toContain('林深')
    expect(html).toContain('行动正文')
    expect(html).toContain('0/4096')
    expect(html).not.toContain('id="node-parent"')
    expect(html).not.toContain('<select')
  })

  test('ActionMarkdownEditor resolves asset images in preview and drops unreferenced images', () => {
    const sample = `## 实验记录\n\n- **火候**控制\n\n![现场证明](asset:${imgOne})`
    const previewHtml = renderToStaticMarkup(createElement(ActionMarkdownEditor, {
      title: '创建行动',
      initialMarkdown: sample,
      initialImages: [
        { assetUuid: imgOne, url: `/api/commands/media/file?assetUuid=${imgOne}`, alt: '现场证明' },
        { assetUuid: imgTwo, url: `/api/commands/media/file?assetUuid=${imgTwo}`, alt: '已移除旧图' },
      ],
      defaultView: 'preview',
      placeholder: '输入行动',
      submitLabel: '发布行动',
      onBack() {},
      onSubmit: async () => true,
    }))
    expect(previewHtml).toContain('<h2>实验记录</h2>')
    expect(previewHtml).toContain('<strong>火候</strong>')
    expect(previewHtml).toContain('<ul>')
    expect(previewHtml).toContain(`/api/commands/media/file?assetUuid=${imgOne}`)
    expect(previewHtml).not.toContain(imgTwo)
    expect(previewHtml).not.toContain('<textarea')

    const splitHtml = renderToStaticMarkup(createElement(ActionMarkdownEditor, {
      title: '创建行动',
      initialMarkdown: sample,
      defaultView: 'split',
      placeholder: '输入行动',
      submitLabel: '发布行动',
      onBack() {},
      onSubmit: async () => true,
    }))
    expect(splitHtml).toContain('<section class="w-full pb-12">')
    expect(splitHtml).toContain('grid-cols-2')
    expect(splitHtml).toContain('<textarea')
    expect(splitHtml).toContain('<h2>实验记录</h2>')
    expect(splitHtml).toContain('图 1/12')
  })

  test('applyMarkdownFormat supports all 13 toolbar actions and image/paste helpers work cleanly', () => {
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
    expect(applyMarkdownFormat('测试文本', 0, 2, 'italic')).toEqual({
      nextValue: '*测试*文本',
      selectionStart: 1,
      selectionEnd: 3,
    })
    expect(applyMarkdownFormat('旧方案', 0, 3, 'strikethrough')).toEqual({
      nextValue: '~~旧方案~~',
      selectionStart: 2,
      selectionEnd: 5,
    })
    expect(applyMarkdownFormat('第一步\n第二步', 0, 7, 'list')).toEqual({
      nextValue: '- 第一步\n- 第二步',
      selectionStart: 0,
      selectionEnd: 11,
    })
    expect(applyMarkdownFormat('', 0, 0, 'ordered-list')).toEqual({
      nextValue: '1. 列表项',
      selectionStart: 3,
      selectionEnd: 6,
    })
    expect(applyMarkdownFormat('1. 已有\n补加\n再补', 0, 12, 'ordered-list')).toEqual({
      nextValue: '1. 已有\n1. 补加\n2. 再补',
      selectionStart: 0,
      selectionEnd: 17,
    })
    expect(applyMarkdownFormat('检查记录', 0, 4, 'task-list')).toEqual({
      nextValue: '- [ ] 检查记录',
      selectionStart: 0,
      selectionEnd: 10,
    })
    expect(applyMarkdownFormat('观察结论', 0, 4, 'quote')).toEqual({
      nextValue: '> 观察结论',
      selectionStart: 0,
      selectionEnd: 6,
    })
    expect(applyMarkdownFormat('print(1)', 0, 8, 'inline-code')).toEqual({
      nextValue: '`print(1)`',
      selectionStart: 1,
      selectionEnd: 9,
    })
    expect(applyMarkdownFormat('前置\n', 2, 2, 'code-block')).toEqual({
      nextValue: '前置\n```\n代码内容\n```\n',
      selectionStart: 7,
      selectionEnd: 11,
    })
    expect(applyMarkdownFormat('', 0, 0, 'link')).toEqual({
      nextValue: '[链接文本](https://)',
      selectionStart: 1,
      selectionEnd: 5,
    })
    expect(applyMarkdownFormat('参考文档', 0, 4, 'link')).toEqual({
      nextValue: '[参考文档](https://)',
      selectionStart: 7,
      selectionEnd: 15,
    })
    expect(applyMarkdownFormat('https://example.com', 0, 19, 'link')).toEqual({
      nextValue: '[链接说明](https://example.com)',
      selectionStart: 1,
      selectionEnd: 5,
    })
    expect(applyMarkdownFormat('前文', 2, 2, 'table')).toEqual({
      nextValue: '前文\n| 列 1 | 列 2 |\n| --- | --- |\n| 内容 1 | 内容 2 |',
      selectionStart: 5,
      selectionEnd: 8,
    })
    expect(applyMarkdownFormat('一段正文', 4, 4, 'divider')).toEqual({
      nextValue: '一段正文\n\n---\n',
      selectionStart: 10,
      selectionEnd: 10,
    })

    expect(applyMarkdownUrlPaste('查看实验日志细节', 2, 6, ' https://example.com/log ')).toEqual({
      nextValue: '查看[实验日志](https://example.com/log)细节',
      selectionStart: 33,
      selectionEnd: 33,
    })
    expect(applyMarkdownUrlPaste('查看实验日志细节', 2, 6, '普通文本')).toBeNull()
    expect(applyMarkdownUrlPaste('https://a.com', 0, 13, 'https://b.com')).toBeNull()

    expect(extractReferencedAssetUuids(`![a](asset:${imgOne.toUpperCase()})\n![b](asset:${imgOne})\n![c](asset:${imgTwo})`)).toEqual([imgOne, imgTwo])
    expect(defaultActionImageAlt('温度读数[1].png')).toBe('温度读数 1')
    expect(defaultActionImageAlt('image.png')).toBe('配图')
    expect(insertMarkdownImages('第一段', 3, 3, [{ alt: '现场图', assetUuid: imgOne }])).toEqual({
      nextValue: `第一段\n![现场图](asset:${imgOne})`,
      selectionStart: 54,
      selectionEnd: 54,
    })
    expect(resolveActionPreviewImages(`图\n![](asset:${imgTwo})`, [
      { assetUuid: imgOne, url: '/u1', alt: '旧图' },
    ], [
      { assetUuid: imgTwo, url: '/u2', alt: '新图' },
    ])).toEqual([{ assetUuid: imgTwo, url: '/u2', alt: '新图' }])

    expect(isActionComposerDraft({ markdown: '内容' })).toBe(true)
    expect(isActionComposerDraft({ markdown: '内容', images: [{ assetUuid: imgOne, url: '/u1', alt: '图' }] })).toBe(true)
    expect(isActionComposerDraft({ markdown: '内容', images: [{ url: '/bad' }] })).toBe(false)
    expect(isActionComposerDraft({})).toBe(false)
    expect(isActionComposerDraft(null)).toBe(false)
  })

  test('ActionEditor pre-fills action markdown and initial images, and disables unchanged submission', () => {
    const html = renderToStaticMarkup(createElement(ActionEditor, {
      node: other,
      onBack() {},
      onConfirm: async () => true,
    }))
    expect(html).toContain('修改行动')
    expect(html).toContain('节点 2')
    expect(html).toContain('图 1/12')
    expect(html).toContain('仅修改本节点的行动记录，不会改动已发布的观点或他人引用快照')
    expect(html).toMatch(/<button class="primary-button" type="submit" disabled=""[^>]*>.*?保存行动<\/button>/)
  })

  test('PersonalActionComposer renders unified document card with concise placeholders, compact toolbar, and no split view or library badge', () => {
    const client = new QueryClient()
    const html = renderToStaticMarkup(
      createElement(
        QueryClientProvider,
        { client },
        createElement(
          ToastProvider,
          null,
          createElement(PersonalActionComposer, {
            onBack() {},
            onCreated() {},
          }),
        ),
      ),
    )

    expect(html).toContain('记录行动')
    expect(html).toContain('title="返回我的"')
    expect(html).not.toContain('quiet-button')
    expect(html).not.toContain('个人行动库')
    expect(html).toContain('placeholder="请输入行动标题"')
    expect(html).toContain('maxLength="64"')
    expect(html).toContain('0/8192')
    expect(html).toContain('最多 9 张')
    expect(html).not.toContain('例如：')
    expect(html).not.toContain('行动标题（必填')
    expect(html).toContain('placeholder="写下这次行动的过程、观察与结果…"')
    expect(html).not.toContain('支持 Markdown')
    expect(html).toContain('编辑')
    expect(html).toContain('预览')
    expect(html).not.toContain('分栏')
    expect(html).not.toContain('⌘/Ctrl + Enter')
    // 标题输入位于同一写作卡片内部、工具栏与正文之前
    const cardPos = html.indexOf('rounded-xl border border-line bg-surface')
    const titleInputPos = html.indexOf('id="personal-action-create-title"')
    const textareaPos = html.indexOf('id="node-action"')
    expect(cardPos).toBeGreaterThan(-1)
    expect(titleInputPos).toBeGreaterThan(cardPos)
    expect(textareaPos).toBeGreaterThan(titleInputPos)
    expect(html).toContain('flex min-h-0 flex-1 flex-col')
    expect(html).not.toContain('max-h-[680px]')

    // 编辑模式复用同一写作页：标题变为「编辑行动」，预填内容，返回指向行动详情
    client.setQueryData(personalActionKeys.detail('act-edit-1'), {
      uuid: 'act-edit-1',
      authorUuid: 'me',
      title: '原有行动标题',
      markdown: '原有行动正文',
      images: [],
      expressionCount: 0,
      version: 2,
      createdAt: '2026-10-01T10:00:00+08:00',
      updatedAt: '2026-10-01T10:00:00+08:00',
    })
    const editHtml = renderToStaticMarkup(
      createElement(
        QueryClientProvider,
        { client },
        createElement(
          ToastProvider,
          null,
          createElement(PersonalActionComposer, {
            actionUuid: 'act-edit-1',
            onBack() {},
            onCreated() {},
          }),
        ),
      ),
    )
    expect(editHtml).toContain('编辑行动')
    expect(editHtml).toContain('title="返回行动详情"')
    expect(editHtml).toContain('value="原有行动标题"')
    expect(editHtml).toContain('原有行动正文')
    expect(editHtml).toMatch(/<button class="primary-button" type="submit" disabled=""[^>]*>.*?保存行动<\/button>/)
  })

  test('inline upload placeholders survive concurrent edits, swap in place without disrupting cursor, and clean up on failure', () => {
    // 1. 在段落末尾插入上传占位锚点
    const inserted = insertUploadingImagePlaceholders('第一段观察', 5, 5, [{ alt: '现场图', token: 'u1' }])
    expect(inserted.nextValue).toBe('第一段观察\n![上传中：现场图…](uploading:u1)')
    expect(countUploadingImagePlaceholders(inserted.nextValue)).toBe(1)

    // 2. 上传期间用户在占位前补字、又在占位后继续打字，光标停在末尾
    const editedWhileUploading = '前置补充：' + inserted.nextValue + '\n继续记录下一步实验'
    const liveCursorAtEnd = editedWhileUploading.length
    const swappedAfter = replaceUploadingImagePlaceholder(
      editedWhileUploading,
      'u1',
      { alt: '现场图', assetUuid: imgOne },
      liveCursorAtEnd,
      liveCursorAtEnd,
    )
    expect(swappedAfter.found).toBe(true)
    expect(swappedAfter.nextValue).toBe(`前置补充：第一段观察\n![现场图](asset:${imgOne})\n继续记录下一步实验`)
    expect(swappedAfter.selectionStart).toBe(swappedAfter.nextValue.length)
    expect(swappedAfter.selectionEnd).toBe(swappedAfter.nextValue.length)

    // 3. 若光标停在占位前方，替换后光标保持原位不动
    const swappedBefore = replaceUploadingImagePlaceholder(
      editedWhileUploading,
      'u1',
      { alt: '现场图', assetUuid: imgOne },
      3,
      3,
    )
    expect(swappedBefore.selectionStart).toBe(3)
    expect(swappedBefore.selectionEnd).toBe(3)

    // 4. 若用户上传期间手动删掉了占位，不强行插回
    const userDeleted = replaceUploadingImagePlaceholder('用户已删除占位', 'u1', { alt: '现场图', assetUuid: imgOne }, 4, 4)
    expect(userDeleted.found).toBe(false)
    expect(userDeleted.nextValue).toBe('用户已删除占位')

    // 5. 上传失败时移除占位并清理多余换行，光标同步前移
    const removed = removeUploadingImagePlaceholder(editedWhileUploading, 'u1', liveCursorAtEnd, liveCursorAtEnd)
    expect(removed.found).toBe(true)
    expect(removed.nextValue).toBe('前置补充：第一段观察\n继续记录下一步实验')
    expect(removed.selectionStart).toBe(removed.nextValue.length)
  })
})
