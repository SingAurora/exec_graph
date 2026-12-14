import { describe, expect, test } from 'bun:test'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expressionKeys } from '../../../entities/expression/api/expressions.ts'
import { ToastProvider } from '../../../shared/ui/toast/Toast.tsx'
import { TooltipProvider } from '../../../shared/ui/tooltip/Tooltip.tsx'
import { ExpressionDetailBody } from './ExpressionDetailBody.tsx'
import { ExpressionConversationPanel, ExpressionTracePanel } from './ExpressionTraceSection.tsx'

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
      uuid: 'msg-0',
      speaker: 'user',
      body: '请结合周末实测整理成一条清晰的火候观点。',
      createdAt: '2026-12-08T09:57:00+08:00',
    },
    {
      uuid: 'msg-1',
      speaker: 'assistant',
      body: '已结合实测记录提炼出核心火候结论。',
      createdAt: '2026-12-08T09:58:00+08:00',
    },
  ],
}

function renderDetail(detailData, props = {}) {
  const client = new QueryClient()
  client.setQueryData(expressionKeys.detail(detailData.uuid), detailData)
  return renderToStaticMarkup(createElement(
    QueryClientProvider,
    { client },
    createElement(
      ToastProvider,
      null,
      createElement(
        TooltipProvider,
        null,
        createElement(ExpressionDetailBody, {
          expressionUuid: detailData.uuid,
          currentUserUuid: 'user-1',
          showTitle: true,
          onOpenExpression() {},
          onOpenProblem() {},
          onRevise() {},
          ...props,
        }),
      ),
    ),
  ))
}

describe('ExpressionDetailBody tabs, trace panel, and left-right AI chat bubbles', () => {
  test('renders 3 tabs (正文 / 关联 / AI 对话) with icon-only edit/delete buttons in header metadata row', () => {
    const html = renderDetail(baseDetail)

    expect(html).toContain('先炒蛋再下番茄更稳')
    expect(html).toContain('回应问题 ·')
    expect(html).toContain('如何稳定炒出浓郁番茄底')
    expect(html).toContain('role="tablist"')
    expect(html).toContain('正文')
    expect(html).toContain('关联')
    expect(html).not.toContain('依据与引用')
    expect(html).toContain('AI 对话')
    expect(html).toContain('title="复制 Markdown"')
    expect(html).toContain('data-expression-copy-markdown')
    expect(html).toContain('title="编辑观点"')
    expect(html).toContain('title="删除观点"')
    expect(html).not.toContain('>编辑<')
    expect(html).not.toContain('>删除<')
    expect(html).not.toContain('继续对话修改')
    expect(html).not.toContain('模型：gemini-2.5-pro')

    const copyPos = html.indexOf('title="复制 Markdown"')
    const editPos = html.indexOf('title="编辑观点"')
    const tablistPos = html.indexOf('role="tablist"')
    expect(copyPos).toBeGreaterThan(-1)
    expect(copyPos).toBeLessThan(editPos)
    expect(editPos).toBeLessThan(tablistPos)
  })

  test('renders copy markdown button for non-author viewers while hiding edit and delete buttons', () => {
    const html = renderDetail(baseDetail, { currentUserUuid: 'other-user' })
    expect(html).toContain('title="复制 Markdown"')
    expect(html).toContain('data-expression-copy-markdown')
    expect(html).toContain('data-expression-tag-trigger')
    expect(html).not.toContain('title="编辑观点"')
    expect(html).not.toContain('title="删除观点"')
  })

  test('renders private tags for signed-in viewer and hides private tag trigger for guests', () => {
    const signedInHtml = renderDetail({ ...baseDetail, myTags: ['火候', '待反驳'] }, { currentUserUuid: 'user-1' })
    expect(signedInHtml).toContain('data-expression-tag-trigger')
    expect(signedInHtml).toContain('data-tag-count="2"')
    expect(signedInHtml).toContain('data-expression-my-tags')
    expect(signedInHtml).toContain('#火候')
    expect(signedInHtml).toContain('#待反驳')

    const guestHtml = renderDetail({ ...baseDetail, myTags: ['火候'] }, { currentUserUuid: '' })
    expect(guestHtml).not.toContain('data-expression-tag-trigger')
    expect(guestHtml).not.toContain('data-expression-my-tags')
  })

  test('omits tab bar when both trace data and AI conversation are empty', () => {
    const html = renderDetail({
      ...baseDetail,
      evidenceActions: [],
      citations: [],
      citedBy: [],
      messages: [],
    })
    expect(html).not.toContain('role="tablist"')
    expect(html).toContain('蛋先盛出再炒番茄出汁')
  })

  test('ExpressionTracePanel lists evidence summary links and semantic citation cards while hiding empty sections', () => {
    const html = renderToStaticMarkup(createElement(ExpressionTracePanel, {
      detail: baseDetail,
      onOpenExpression() {},
    }))
    expect(html).toContain('行动依据')
    expect(html).toContain('href="#action?actionUuid=act-1"')
    expect(html).toContain('周末中午下锅实测')
    expect(html).toContain('中火先把鸡蛋炒嫩盛出，再下番茄煸出浓汁。')
    expect(html).not.toContain('>步骤</h3>')
    expect(html).toContain('引用观点')
    expect(html).toContain('番茄切块大小对出汁的影响')
    expect(html).toContain('被引用 · 林深')
    expect(html).toContain('>理由<')
    expect(html).toContain('切小块确实出汁快，但火太猛容易糊底。')
    expect(html).not.toMatch(/line-clamp-2[^>]*>切小块确实出汁快/)
    expect(html).not.toContain('评语：')
    expect(html).toContain('text-warning')
    expect(html).not.toContain('amber-500')
    // citedBy 为空，不渲染「被引用」小节标题
    expect(html).not.toContain('<span>被引用</span>')
  })

  test('ExpressionDetailBody renders full problem review footnote without 2-line clamping for both discuss and define problems', () => {
    const discussHtml = renderDetail({
      ...baseDetail,
      problem: {
        uuid: 'prob-discuss',
        kind: 'discuss',
        title: '你煮番茄面最推荐的一个提香技巧？',
        reviewSummary: '基于真实下锅实测，给出了关火前淋香油的时机与口感反馈，完整展示不截断。',
        reviewReasoningMarkdown: '额外过程文本在交流型中不展开。',
        reviewModel: 'deepseek-flash',
      },
    })
    expect(discussHtml).toContain('data-expression-problem-review')
    expect(discussHtml).toContain('规则核验')
    expect(discussHtml).toContain('基于真实下锅实测，给出了关火前淋香油的时机与口感反馈，完整展示不截断。')
    expect(discussHtml).not.toMatch(/line-clamp-2[^>]*data-expression-problem-review-summary/)
    expect(discussHtml).not.toContain('data-expression-problem-review-toggle')

    const defineHtml = renderDetail({
      ...baseDetail,
      problem: {
        uuid: 'prob-define',
        kind: 'define',
        title: '如何把番茄面汤底熬浓不糊锅？',
        reviewSummary: '补齐中小火 6 分钟出沙与厚底不粘锅防糊核心变量，符合问题规则要求。',
        reviewReasoningMarkdown: '对比前版补充了防糊锅关键约束。',
        reviewModel: 'deepseek-flash',
      },
    })
    expect(defineHtml).toContain('规则核验')
    expect(defineHtml).not.toContain('评优依据')
    expect(defineHtml).toContain('补齐中小火 6 分钟出沙与厚底不粘锅防糊核心变量，符合问题规则要求。')
    expect(defineHtml).not.toContain('data-expression-problem-review-toggle')
  })

  test('ExpressionConversationPanel renders author messages as right bubbles and AI replies full-width without bubbles', () => {
    const html = renderToStaticMarkup(createElement(ExpressionConversationPanel, {
      detail: baseDetail,
    }))
    expect(html).toContain('生成模型：gemini-2.5-pro')
    expect(html).toContain('data-chat-side="right" data-chat-bubble="true"')
    expect(html).toContain('data-chat-side="left" data-chat-bubble="false"')
    expect(html).not.toContain('rounded-bl-sm')
    expect(html).toContain('请结合周末实测整理成一条清晰的火候观点。')
    expect(html).toContain('已结合实测记录提炼出核心火候结论。')
  })
})
