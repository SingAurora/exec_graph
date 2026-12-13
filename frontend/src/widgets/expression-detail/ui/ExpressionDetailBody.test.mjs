import { describe, expect, test } from 'bun:test'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expressionKeys } from '../../../entities/expression/api/expressions.ts'
import { ToastProvider } from '../../../shared/ui/toast/Toast.tsx'
import { ExpressionDetailBody } from './ExpressionDetailBody.tsx'
import { ExpressionTraceSection } from './ExpressionTraceSection.tsx'

const baseDetail = {
  uuid: 'expr-1',
  graphUuid: 'graph-1',
  graphTitle: '一锅番茄面的复盘与引用',
  authorUuid: 'user-1',
  author: { uuid: 'user-1', name: '乔', avatar: '' },
  title: '先炒蛋再下番茄更稳',
  markdown: '蛋先盛出再炒番茄出汁，成品不容易散。',
  model: 'gemini-2.5-pro',
  citationCount: 1,
  evidenceCount: 1,
  version: 1,
  createdAt: '2026-12-08T10:00:00+08:00',
  updatedAt: '2026-12-08T10:00:00+08:00',
  problem: { uuid: 'prob-1', title: '如何稳定炒出浓郁番茄底' },
  evidenceActions: [
    {
      uuid: 'act-1',
      title: '周末中午下锅实测',
      markdown: '### 步骤\n\n中火先把鸡蛋炒嫩盛出，再下番茄煸出浓汁。',
      createdAt: '2026-12-07T12:00:00+08:00',
    },
  ],
  citations: [
    {
      uuid: 'cite-1',
      graphUuid: 'graph-1',
      sourceExpressionUuid: 'expr-0',
      sourceTitle: '番茄切块大小对出汁的影响',
      sourceAuthor: { uuid: 'user-2', name: '林深', avatar: '' },
      targetExpressionUuid: 'expr-1',
      targetTitle: '先炒蛋再下番茄更稳',
      targetAuthor: { uuid: 'user-1', name: '乔', avatar: '' },
      stance: 'doubt',
      opinion: '切小块确实出汁快，但火太猛容易糊底。',
      createdAt: '2026-12-08T10:00:00+08:00',
    },
  ],
  citedBy: [],
  messages: [
    {
      uuid: 'msg-1',
      speaker: 'assistant',
      body: '已结合实测记录提炼出核心火候结论。',
      createdAt: '2026-12-08T09:58:00+08:00',
    },
  ],
}

describe('ExpressionDetailBody and ExpressionTraceSection', () => {
  test('renders clean reading header with problem context strip, quiet action controls, and hides model badge from top metadata', () => {
    const client = new QueryClient()
    client.setQueryData(expressionKeys.detail('expr-1'), baseDetail)

    const html = renderToStaticMarkup(createElement(
      QueryClientProvider,
      { client },
      createElement(
        ToastProvider,
        null,
        createElement(ExpressionDetailBody, {
          expressionUuid: 'expr-1',
          currentUserUuid: 'user-1',
          showTitle: true,
          onOpenExpression() {},
          onOpenProblem() {},
          onRevise() {},
        }),
      ),
    ))

    expect(html).toContain('先炒蛋再下番茄更稳')
    expect(html).toContain('回应问题 ·')
    expect(html).toContain('如何稳定炒出浓郁番茄底')
    expect(html).toContain('编辑')
    expect(html).toContain('删除')
    expect(html).not.toContain('继续对话修改')
    expect(html).not.toContain('模型：gemini-2.5-pro')
    // 编辑与删除按钮位于正文左下角、溯源区之前，保持低干扰
    const bodyPos = html.indexOf('蛋先盛出再炒番茄出汁')
    const editPos = html.indexOf('>编辑<')
    const tracePos = html.indexOf('data-expression-trace')
    expect(editPos).toBeGreaterThan(bodyPos)
    expect(tracePos).toBeGreaterThan(editPos)
    // 数量 > 0 的溯源项可见，0 条的「被引用」隐藏
    expect(html).toContain('行动依据')
    expect(html).toContain('引用观点')
    expect(html).toContain('AI 对话')
    expect(html).not.toContain('被引用')
  })

  test('omits trace section completely when all trace lists are empty', () => {
    const emptyHtml = renderToStaticMarkup(createElement(ExpressionTraceSection, {
      detail: { ...baseDetail, evidenceActions: [], citations: [], citedBy: [], messages: [] },
      onOpenExpression() {},
    }))
    expect(emptyHtml).toBe('')
  })

  test('renders evidence summary link cards, semantic citation cards with 理由 tag, and model inside AI conversation', () => {
    const evidenceHtml = renderToStaticMarkup(createElement(ExpressionTraceSection, {
      detail: baseDetail,
      initialTab: 'evidence',
      onOpenExpression() {},
    }))
    expect(evidenceHtml).toContain('href="#action?actionUuid=act-1"')
    expect(evidenceHtml).toContain('周末中午下锅实测')
    expect(evidenceHtml).toContain('中火先把鸡蛋炒嫩盛出，再下番茄煸出浓汁。')
    expect(evidenceHtml).not.toContain('<h3')

    const citationsHtml = renderToStaticMarkup(createElement(ExpressionTraceSection, {
      detail: baseDetail,
      initialTab: 'citations',
      onOpenExpression() {},
    }))
    expect(citationsHtml).toContain('番茄切块大小对出汁的影响')
    expect(citationsHtml).toContain('被引用 · 林深')
    expect(citationsHtml).toContain('>理由<')
    expect(citationsHtml).not.toContain('评语：')
    expect(citationsHtml).toContain('text-warning')
    expect(citationsHtml).not.toContain('amber-500')

    const convHtml = renderToStaticMarkup(createElement(ExpressionTraceSection, {
      detail: baseDetail,
      initialTab: 'conversation',
      onOpenExpression() {},
    }))
    expect(convHtml).toContain('生成模型：gemini-2.5-pro')
    expect(convHtml).toContain('已结合实测记录提炼出核心火候结论。')
  })
})
