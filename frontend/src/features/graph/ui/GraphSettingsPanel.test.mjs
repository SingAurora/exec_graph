import { describe, expect, test } from 'bun:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { ToastProvider } from '../../../shared/ui/toast/Toast.tsx'
import { TooltipProvider } from '../../../shared/ui/tooltip/Tooltip.tsx'
import {
  canRestoreDefaultGraphPrompt,
  isGraphSettingsDirty,
  normalizeGraphPrompt,
} from '../lib/settings-form.ts'
import { DeleteGraph } from './DeleteGraph.tsx'
import { GraphSettingsPanel } from './GraphSettingsPanel.tsx'

const baseGraph = {
  uuid: 'graph-1',
  ownerUuid: 'user-1',
  participantUuids: ['user-1'],
  title: '一锅番茄面的复盘',
  description: '记录不同煮面做法。',
  descriptionMarkdown: false,
  avatar: '',
  backgroundImage: '',
  expressionPrompt: '',
  createdAt: '2026-12-01T08:00:00+08:00',
  updatedAt: '2026-12-01T08:00:00+08:00',
}

const wrap = (node) => renderToStaticMarkup(createElement(
  ToastProvider,
  null,
  createElement(TooltipProvider, null, node),
))

describe('graph settings form state helpers', () => {
  test('treats unchanged form with loaded platform default prompt as clean', () => {
    const draft = {
      title: baseGraph.title,
      description: baseGraph.description,
      descriptionMarkdown: false,
      avatar: '',
      backgroundImage: '',
      expressionPrompt: '平台默认表达提示词',
    }
    expect(isGraphSettingsDirty(baseGraph, draft, '平台默认表达提示词')).toBe(false)
    expect(canRestoreDefaultGraphPrompt('平台默认表达提示词', '平台默认表达提示词')).toBe(false)
  })

  test('detects dirty changes and normalizes restored default prompt back to empty string', () => {
    const customGraph = { ...baseGraph, expressionPrompt: '自定义表达提示词' }
    const restoredDraft = {
      title: customGraph.title,
      description: customGraph.description,
      descriptionMarkdown: false,
      avatar: '',
      backgroundImage: '',
      expressionPrompt: '平台默认表达提示词',
    }
    expect(canRestoreDefaultGraphPrompt('自定义表达提示词', '平台默认表达提示词')).toBe(true)
    expect(normalizeGraphPrompt('平台默认表达提示词', '平台默认表达提示词')).toBe('')
    expect(isGraphSettingsDirty(customGraph, restoredDraft, '平台默认表达提示词')).toBe(true)
  })
})

describe('GraphSettingsPanel & DeleteGraph rendering', () => {
  test('renders side-by-side images, grouped sections, and disabled save/reset buttons before edits', () => {
    const html = wrap(createElement(GraphSettingsPanel, {
      graph: baseGraph,
      canEdit: true,
      onSave() {},
    }))

    expect(html).not.toContain('>图设置<')
    expect(html).toContain('基本信息')
    expect(html).toContain('观点提示词')
    expect(html).toContain('flex flex-wrap items-start gap-x-6 gap-y-4')
    expect(html).toContain('图头像')
    expect(html).toContain('背景图')
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>重置<\/button>/)
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>保存<\/button>/)
    expect(html).not.toContain('/40')
  })

  test('shows permission explanation for non-editable participants', () => {
    const html = wrap(createElement(GraphSettingsPanel, {
      graph: baseGraph,
      canEdit: false,
      onSave() {},
    }))

    expect(html).toContain('仅创建者和主要贡献者可修改引文图基本信息与提示词')
    expect(html).toContain('引文图提示词当前只读')
    expect(html).not.toContain('>基本信息<')
    expect(html).not.toContain('id="graph-title"')
  })

  test('renders disabledReason inline beneath DeleteGraph heading', () => {
    const html = wrap(createElement(DeleteGraph, {
      title: baseGraph.title,
      nodeCount: 3,
      disabledReason: '已有其他人参与，仅图主可删除',
      onDelete: () => false,
    }))

    expect(html).toContain('删除引文图')
    expect(html).toContain('已有其他人参与，仅图主可删除')
  })
})
