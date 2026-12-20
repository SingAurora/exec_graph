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
  test('renders avatar and cover as ordinary stacked settings fields with default buttons', () => {
    const html = wrap(createElement(GraphSettingsPanel, {
      graph: baseGraph,
      canEdit: true,
      onSave() {},
    }))

    expect(html).not.toContain('>图设置<')
    expect(html).toContain('基本信息')
    expect(html).not.toContain('观点提示词')
    expect(html).toContain('引文图头像')
    expect(html).toContain('引文图头图')
    // 校验上下结构顺序：标题+重置行在前、预览居中、上传按钮在预览下方（与个人资料设置一致）
    expect(html.indexOf('使用文字头像')).toBeGreaterThan(html.indexOf('引文图头像'))
    expect(html.indexOf('上传头像')).toBeGreaterThan(html.indexOf('使用文字头像'))
    expect(html.indexOf('引文图头图')).toBeGreaterThan(html.indexOf('上传头像'))
    expect(html.indexOf('使用默认头图')).toBeGreaterThan(html.indexOf('引文图头图'))
    expect(html.indexOf('上传头图')).toBeGreaterThan(html.indexOf('使用默认头图'))
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>.*使用文字头像<\/button>/)
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>.*使用默认头图<\/button>/)
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>重置<\/button>/)
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>保存<\/button>/)
    expect(html).not.toContain('/40')
  })

  test('enables text avatar and default cover buttons when custom images are set', () => {
    const html = wrap(createElement(GraphSettingsPanel, {
      graph: {
        ...baseGraph,
        avatar: 'https://example.com/graph-avatar.png',
        backgroundImage: 'https://example.com/graph-cover.png',
      },
      canEdit: true,
      onSave() {},
    }))

    expect(html).toContain('更换头像')
    expect(html).toContain('更换头图')
    expect(html).not.toMatch(/<button[^>]*disabled=""[^>]*>.*使用文字头像<\/button>/)
    expect(html).not.toMatch(/<button[^>]*disabled=""[^>]*>.*使用默认头图<\/button>/)
  })

  test('shows permission explanation for non-editable participants', () => {
    const html = wrap(createElement(GraphSettingsPanel, {
      graph: baseGraph,
      canEdit: false,
      onSave() {},
    }))

    expect(html).toContain('仅创建者可修改引文图基本信息')
    expect(html).toContain('更多管理功能还在开发中')
    expect(html).not.toContain('引文图提示词当前只读')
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
