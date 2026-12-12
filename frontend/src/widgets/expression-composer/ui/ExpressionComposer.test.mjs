import { describe, expect, test } from 'bun:test'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expressionKeys } from '../../../entities/expression/api/expressions.ts'
import { ToastProvider } from '../../../shared/ui/toast/Toast.tsx'
import { ExpressionComposer } from './ExpressionComposer.tsx'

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

describe('ExpressionComposer standalone workbench', () => {
  test('renders standalone header, 3 premises (excluding self from citations), AI dialogue, and preview pane', () => {
    const client = new QueryClient()
    client.setQueryData(['personal-actions', 'composer-candidates', 'user-1'], {
      items: [{
        uuid: 'act-1',
        authorUuid: 'user-1',
        title: '中小火慢熬对照',
        markdown: '中小火熬 12 分钟更容易出沙。',
        images: [],
        expressionCount: 0,
        version: 1,
        createdAt: '2026-12-01T08:00:00+08:00',
        updatedAt: '2026-12-01T08:00:00+08:00',
      }],
      page: 1,
      pageSize: 50,
      total: 1,
      hasMore: false,
    })
    client.setQueryData(['expressions', 'composer-candidates', 'graph-1'], {
      items: [
        {
          uuid: 'expr-self',
          graphUuid: 'graph-1',
          authorUuid: 'user-1',
          author: { uuid: 'user-1', name: '乔', avatar: '' },
          title: '我自己的旧观点',
          markdown: '本人观点不应出现在他人引用列表。',
          model: 'deepseek-reasoner',
          evidenceCount: 1,
          citationCount: 0,
          version: 1,
          createdAt: '2026-12-01T09:00:00+08:00',
          updatedAt: '2026-12-01T09:00:00+08:00',
        },
        {
          uuid: 'expr-other',
          graphUuid: 'graph-1',
          authorUuid: 'user-2',
          author: { uuid: 'user-2', name: '林', avatar: '' },
          title: '去皮番茄的汤底更顺滑',
          markdown: '提前去皮能显著减少番茄皮发硬。',
          model: 'deepseek-reasoner',
          evidenceCount: 1,
          citationCount: 2,
          version: 1,
          createdAt: '2026-12-01T09:30:00+08:00',
          updatedAt: '2026-12-01T09:30:00+08:00',
        },
      ],
      page: 1,
      pageSize: 50,
      total: 2,
      hasMore: false,
    })

    const html = renderToStaticMarkup(createElement(
      QueryClientProvider,
      { client },
      createElement(
        ToastProvider,
        null,
        createElement(ExpressionComposer, {
          graph,
          currentUserUuid: 'user-1',
          onBack() {},
          onPublished() {},
        }),
      ),
    ))

    expect(html).toContain('返回引文图')
    expect(html).toContain('写观点')
    expect(html).toContain('发布这条观点')
    expect(html).toContain('三个推理前提')
    expect(html).toContain('围绕真实实操变量与引用边界进行推导。')
    expect(html).toContain('中小火慢熬对照')
    expect(html).toContain('去皮番茄的汤底更顺滑')
    expect(html).not.toContain('我自己的旧观点')
    expect(html).toContain('最终对外展示的观点文本')
    expect(html).toContain('推理生成')
    expect(html).not.toContain('role="dialog"')
  })

  test('renders revising header when expressionUuid is supplied', () => {
    const client = new QueryClient()
    client.setQueryData(expressionKeys.detail('expr-1'), {
      uuid: 'expr-1',
      graphUuid: 'graph-1',
      graphTitle: graph.title,
      authorUuid: 'user-1',
      title: '已有观点标题',
      markdown: '已有观点正文。',
      model: 'deepseek-reasoner',
      conversationUuid: 'conv-1',
      evidenceCount: 0,
      citationCount: 0,
      version: 2,
      createdAt: '2026-12-01T09:00:00+08:00',
      updatedAt: '2026-12-01T09:00:00+08:00',
      evidenceActions: [],
      citations: [],
      citedBy: [],
      messages: [],
    })

    const html = renderToStaticMarkup(createElement(
      QueryClientProvider,
      { client },
      createElement(
        ToastProvider,
        null,
        createElement(ExpressionComposer, {
          graph,
          currentUserUuid: 'user-1',
          expressionUuid: 'expr-1',
          onBack() {},
          onPublished() {},
        }),
      ),
    ))

    expect(html).toContain('修改观点')
    expect(html).toContain('确认更新观点')
  })
})
