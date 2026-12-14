import { describe, expect, test } from 'bun:test'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expressionKeys } from '../../../entities/expression/api/expressions.ts'
import { ToastProvider } from '../../../shared/ui/toast/Toast.tsx'
import { TooltipProvider } from '../../../shared/ui/tooltip/Tooltip.tsx'
import { LocalDraftControls } from '../../../shared/ui/LocalDraftControls.tsx'
import { ExpressionComposer } from './ExpressionComposer.tsx'
import { ExpressionComposerChatTab } from './ExpressionComposerChatTab.tsx'
import { PublishReadinessIndicator, PublishReadinessList } from './PublishReadinessIndicator.tsx'

const graph = {
  uuid: 'graph-1',
  title: '一锅番茄面的复盘与引用',
  description: '记录不同煮面做法的效果差异。',
  expressionPrompt: '围绕真实实操变量与引用边界进行推导。',
  avatar: '',
  backgroundImage: '',
  ownerUuid: 'user-1',
  participantUuids: ['user-1', 'user-2'],
  createdAt: '2026-12-01T08:00:00+08:00',
  version: 1,
}

function renderComposer(client, props) {
  return renderToStaticMarkup(createElement(
    QueryClientProvider,
    { client },
    createElement(
      TooltipProvider,
      null,
      createElement(
        ToastProvider,
        null,
        createElement(ExpressionComposer, props),
      ),
    ),
  ))
}

describe('ExpressionComposer standalone workbench', () => {
  test('renders full-width 4-tab card including standalone guide tab and picker triggers', () => {
    const client = new QueryClient()

    const html = renderComposer(client, {
      graph,
      currentUserUuid: 'user-1',
      onBack() {},
      onPublished() {},
    })

    expect(html).toContain('返回引文图')
    expect(html).toContain('写观点')
    expect(html).toContain('发布这条观点')
    expect(html).not.toMatch(/<button[^>]*title="[^"]*"[^>]*>(?:(?!<\/button>)[\s\S])*?发布这条观点/)
    expect(html).toContain('data-publish-readiness="blocked"')
    expect(html).toContain('不满足发布条件')
    expect(html).not.toContain('等待生成')
    expect(html).toContain('role="tablist"')
    expect(html).toContain('AI 对话')
    expect(html).toContain('关联')
    expect(html).toContain('观点规范')
    expect(html).toContain('data-composer-guide')
    expect(html).not.toContain('本引文图提示词')
    expect(html).not.toContain('围绕真实实操变量与引用边界进行推导。')
    expect(html).toContain('AI 已经知道这些约定')
    expect(html).toContain('已关联：问题 0 · 行动 0 · 引用 0')
    expect(html).toContain('说说你想表达的想法')
    expect(html).toContain('placeholder="说说你的想法…"')
    expect(html).toContain('data-composer-chat')
    expect(html).toContain('data-composer-relations')
    expect(html).toContain('data-composer-preview')
    expect(html).toContain('关联问题')
    expect(html).toContain('选择问题')
    expect(html).toContain('暂未关联问题')
    expect(html).toContain('选择行动')
    expect(html).toContain('选择观点')
    expect(html).toContain('暂未关联行动依据')
    expect(html).toContain('暂未引用观点')
    expect(html).not.toContain('快捷记行动')
    expect(html).toContain('还没有生成观点')
    expect(html).not.toContain('去 AI 对话')
    expect(html).not.toContain('role="dialog"')

    const readyHtml = renderToStaticMarkup(createElement(PublishReadinessIndicator, {
      blockers: [],
      onSelectTab() {},
    }))
    expect(readyHtml).toContain('data-publish-readiness="ready"')
    expect(readyHtml).toContain('可发布')

    const listHtml = renderToStaticMarkup(createElement(PublishReadinessList, {
      blockers: [
        {
          key: 'draft',
          label: '尚未生成观点正文',
          detail: '请先在「AI 对话」中说明想法，生成观点草稿。',
          targetTab: 'chat',
          actionLabel: '去对话',
        },
        {
          key: 'citations',
          label: '还有 1 条引用待补全态度与理由',
          detail: '请在对话中说明你对他人引文的看法，由 AI 自动回填；或在「关联」中移除。',
          targetTab: 'chat',
          actionLabel: '去对话',
          secondaryTab: 'relations',
          secondaryLabel: '看关联',
        },
      ],
      onSelectTab() {},
    }))
    expect(listHtml).toContain('发布前还需完成（2）')
    expect(listHtml).toContain('尚未生成观点正文')
    expect(listHtml).toContain('还有 1 条引用待补全态度与理由')
    expect(listHtml).toContain('去对话')
    expect(listHtml).toContain('看关联')
  })

  test('renders revising mode with AI-filled read-only citations, locked self-citation, and problem rule banner', () => {
    const client = new QueryClient()
    client.setQueryData(expressionKeys.detail('expr-1'), {
      uuid: 'expr-1',
      graphUuid: 'graph-1',
      graphTitle: graph.title,
      authorUuid: 'user-1',
      title: '已有观点标题',
      markdown: '已有观点正文。',
      model: 'deepseek-flash',
      conversationUuid: 'conv-1',
      evidenceCount: 1,
      citationCount: 2,
      problem: {
        uuid: 'prob-1',
        kind: 'define',
        title: '如何让番茄汤底稳定出沙',
        ruleText: '- 必须提供两组不同火候对照记录。\n- 写明锅具差异。',
      },
      version: 2,
      createdAt: '2026-12-01T09:00:00+08:00',
      updatedAt: '2026-12-01T09:00:00+08:00',
      evidenceActions: [
        {
          uuid: 'act-1',
          title: '中小火慢熬对照',
          markdown: '中小火熬 12 分钟更容易出沙。',
          createdAt: '2026-12-01T08:00:00+08:00',
        },
      ],
      citations: [
        {
          uuid: 'cit-1',
          sourceExpressionUuid: 'expr-other',
          sourceTitle: '去皮番茄的汤底更顺滑',
          sourceMarkdownExcerpt: '提前去皮能显著减少番茄皮发硬。',
          sourceAuthor: { uuid: 'user-2', name: '林', avatar: '' },
          targetExpressionUuid: 'expr-1',
          stance: 'adopt',
          opinion: '实测一致，去皮确实明显更顺滑。',
          createdAt: '2026-12-01T09:00:00+08:00',
        },
        {
          uuid: 'cit-self',
          sourceExpressionUuid: 'expr-self-prev',
          sourceTitle: '我自己的前序观点',
          sourceMarkdownExcerpt: '先控制火候再放盐。',
          sourceAuthor: { uuid: 'user-1', name: '乔', avatar: '' },
          targetExpressionUuid: 'expr-1',
          stance: 'doubt',
          opinion: '会被强制替换为固定文案',
          createdAt: '2026-12-01T09:05:00+08:00',
        },
      ],
      citedBy: [],
      messages: [
        { uuid: 'm1', sequenceNumber: 1, speaker: 'user', body: '请帮我收束一下火候与出沙的关系。', createdAt: '2026-12-01T09:00:00+08:00' },
        { uuid: 'm2', sequenceNumber: 2, speaker: 'ai', body: '已按中小火控温逻辑整理出初稿。', createdAt: '2026-12-01T09:00:05+08:00' },
      ],
    })

    const html = renderComposer(client, {
      graph,
      currentUserUuid: 'user-1',
      expressionUuid: 'expr-1',
      onBack() {},
      onPublished() {},
    })

    expect(html).toContain('修改观点')
    expect(html).toContain('确认更新观点')
    expect(html).toContain('已关联：问题 1 · 行动 1 · 引用 2')
    expect(html).toContain('data-selected-problem="prob-1"')
    expect(html).toContain('data-problem-kind="define"')
    expect(html).toContain('如何让番茄汤底稳定出沙')
    expect(html).toContain('data-selected-problem-rule')
    expect(html).toContain('<li>必须提供两组不同火候对照记录。</li>')
    expect(html).toContain('更换问题')
    // AI 聊天区不再展示冗长的「关联问题」顶部横幅，由 Tab 栏右侧悬浮发布条件统一承接
    expect(html).not.toContain('data-problem-rule-status=')
    expect(html).not.toContain('关联问题：如何让番茄汤底稳定出沙')
    expect(html).toContain('data-selected-action="act-1"')
    expect(html).toContain('data-action-expand-toggle="act-1"')
    expect(html).toContain('中小火慢熬对照')
    expect(html).toContain('data-selected-citation="expr-other"')
    expect(html).toContain('data-citation-expand-toggle="expr-other"')
    expect(html).toContain('data-ai-filled-citation="true"')
    expect(html).toContain('去皮番茄的汤底更顺滑')
    expect(html).toContain('实测一致，去皮确实明显更顺滑。')
    expect(html).toContain('data-selected-citation="expr-self-prev"')
    expect(html).toContain('data-self-citation-locked="true"')
    expect(html).toContain('延续本人既有观点')
    expect(html).not.toContain('会被强制替换为固定文案')
    expect(html).not.toContain('<input type="text"')
    expect(html).toContain('data-chat-side="right"')
    expect(html).toContain('data-chat-bubble="true"')
    expect(html).toContain('data-chat-side="left"')
    expect(html).toContain('data-chat-bubble="false"')
    expect(html).toContain('deepseek-flash')
    expect(html).toContain('data-preview-draft-state="published"')
    expect(html).toContain('当前已发布版本')
    expect(html).toContain('已有观点标题')
    expect(html).toContain('已有观点正文。')
    // 去掉「关联 / 观点」Tab 上冗余的常驻蓝点
    expect(html).not.toContain('title="有引用观点待 AI 补全态度与理由"')
    expect(html).not.toContain('title="已生成新一版草稿"')
  })

  test('prompts AI dialogue to fill pending citation attitude without rendering manual reason inputs', () => {
    const client = new QueryClient()
    client.setQueryData(expressionKeys.detail('expr-pending-cite'), {
      uuid: 'expr-pending-cite',
      graphUuid: 'graph-1',
      graphTitle: graph.title,
      authorUuid: 'user-1',
      title: '标题',
      markdown: '正文',
      model: 'deepseek-flash',
      conversationUuid: 'conv-2',
      evidenceCount: 0,
      citationCount: 1,
      version: 1,
      createdAt: '2026-12-01T09:00:00+08:00',
      updatedAt: '2026-12-01T09:00:00+08:00',
      evidenceActions: [],
      citations: [
        {
          uuid: 'cit-empty',
          sourceExpressionUuid: 'expr-other',
          sourceTitle: '他人观点',
          sourceMarkdownExcerpt: '摘要',
          sourceAuthor: { uuid: 'user-2', name: '林', avatar: '' },
          targetExpressionUuid: 'expr-pending-cite',
          stance: 'doubt',
          opinion: '',
          createdAt: '2026-12-01T09:00:00+08:00',
        },
      ],
      citedBy: [],
      messages: [],
    })

    const html = renderComposer(client, {
      graph,
      currentUserUuid: 'user-1',
      expressionUuid: 'expr-pending-cite',
      onBack() {},
      onPublished() {},
    })

    expect(html).toContain('data-publish-readiness="blocked"')
    expect(html).toContain('不满足发布条件')
    // AI 对话输入框上方不再堆叠引用待补全横幅，由 Tab 栏右侧悬浮发布条件统一提示
    expect(html).not.toContain('有 1 条引用观点待 AI 补全态度与理由')
    expect(html).toContain('data-citation-pending-ai="true"')
    expect(html).toContain('待在「AI 对话」中说明你的看法，由 AI 自动判定态度并填写理由')
    expect(html).not.toContain('<input type="text"')
  })

  test('renders optimistic user bubble and loading indicator immediately on first turn before AI replies', () => {
    const html = renderToStaticMarkup(createElement(ExpressionComposerChatTab, {
      selectedProblem: null,
      problemRuleStatus: 'none',
      graphPromptFeedback: '',
      messages: [],
      pendingUserMessage: '先炒蛋盛出再下番茄更稳',
      draftReady: false,
      selectedActionCount: 0,
      selectedCitationCount: 0,
      chatInput: '',
      chatLength: 0,
      chatOverLimit: false,
      sending: true,
      errorText: '',
      onChatInputChange() {},
      onSend() {},
      onOpenRelations() {},
      onOpenPreview() {},
    }))

    expect(html).not.toContain('说说你想表达的想法')
    expect(html).toContain('data-chat-pending="true"')
    expect(html).toContain('先炒蛋盛出再下番茄更稳')
    expect(html).toContain('data-chat-sending="true"')
    expect(html).toContain('AI 检索与思考中…')
    expect(html).toContain('title="AI 推理中…"')
  })

  test('LocalDraftControls renders quiet saved, restored, and retryable error states with clear button', () => {
    const savedHtml = renderToStaticMarkup(createElement(LocalDraftControls, {
      status: 'saved',
      hasDraft: true,
      savedAt: '2026-12-14T00:05:00+08:00',
      onDiscard() {},
    }))
    expect(savedHtml).toContain('data-cloud-draft-status="saved"')
    expect(savedHtml).toContain('草稿已保存')
    expect(savedHtml).toContain('data-cloud-draft-clear')
    expect(savedHtml).toContain('清空')

    const restoredHtml = renderToStaticMarkup(createElement(LocalDraftControls, {
      status: 'saved',
      hasDraft: true,
      restored: true,
      onDiscard() {},
    }))
    expect(restoredHtml).toContain('已恢复上次草稿')

    const errorHtml = renderToStaticMarkup(createElement(LocalDraftControls, {
      status: 'error',
      hasDraft: true,
      onDiscard() {},
      onRetry() {},
    }))
    expect(errorHtml).toContain('草稿保存失败')
    expect(errorHtml).toContain('重试')
  })
})
