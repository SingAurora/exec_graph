import { describe, expect, it } from 'bun:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import {
  AssistantSuggestedRelationsCard,
  AssistantToolTraceBar,
} from './ComposerAssistantEnhancements.tsx'

describe('ComposerAssistantEnhancements', () => {
  it('渲染 AI 只读检索轨迹摘要，空列表时不输出占位块', () => {
    expect(renderToStaticMarkup(createElement(AssistantToolTraceBar, { traces: [] }))).toBe('')

    const html = renderToStaticMarkup(
      createElement(AssistantToolTraceBar, {
        traces: [
          { tool: 'search_my_actions', label: '检索我的行动', summary: '关键词「番茄膏」命中 1 条' },
          { tool: 'find_user_profile_and_common_ground', label: '分析作者与共同点', summary: '乔 · 2 张共同图' },
        ],
      }),
    )
    expect(html).toContain('data-ai-tool-traces')
    expect(html).toContain('已主动查阅 2 项平台资料')
    expect(html).toContain('检索我的行动 / 分析作者与共同点')
  })

  it('渲染推荐行动与跨图推荐引用卡片，并区分待加入与已加入状态', () => {
    const html = renderToStaticMarkup(
      createElement(AssistantSuggestedRelationsCard, {
        graphUuid: 'graph-a',
        actions: [
          { uuid: 'act-1', title: '番茄膏实测', markdown: '加半勺更浓稠', createdAt: '2026-12-14T10:00:00Z' },
        ],
        citations: [
          {
            uuid: 'expr-ext',
            graphUuid: 'graph-b',
            graphTitle: '手冲咖啡实验',
            authorUuid: 'user-bob',
            authorName: '乔',
            title: '前段高温后段降温',
            markdown: '控温防焦苦',
            isSelf: false,
          },
        ],
        selectedActionIds: new Set(['act-1']),
        selectedCitationIds: new Set(),
        onAdoptAction() {},
        onAdoptCitation() {},
      }),
    )

    expect(html).toContain('data-ai-suggested-relations')
    expect(html).toContain('番茄膏实测')
    expect(html).toContain('已加入')
    expect(html).toContain('前段高温后段降温')
    expect(html).toContain('来自《手冲咖啡实验》')
    expect(html).toContain('加入引用')
  })
})
