import { describe, expect, test } from 'bun:test'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { personalActionKeys } from '../../../entities/personal-action/api/personal-actions.ts'
import { ToastProvider } from '../../../shared/ui/toast/Toast.tsx'
import { PersonalActionList } from '../../personal-action-list/ui/PersonalActionList.tsx'
import { PersonalActionDetail } from './PersonalActionDetail.tsx'

const sampleAction = {
  uuid: 'action-1',
  authorUuid: 'user-qiao',
  author: { uuid: 'user-qiao', name: '乔', avatar: '' },
  title: '熟铁锅与不粘锅起沙效率实测',
  markdown: '同一灶眼中小火档位对比：厚底不粘锅 6 分钟稳定出沙。',
  images: [],
  expressionCount: 2,
  linkedExpressions: [
    {
      uuid: 'expr-1',
      graphUuid: 'graph-1',
      graphTitle: '一锅番茄面的复盘与引用',
      title: '决定汤底浓稠且不糊锅的关键',
      createdAt: '2026-10-02T10:00:00+08:00',
    },
  ],
  version: 1,
  createdAt: '2026-10-01T10:00:00+08:00',
  updatedAt: '2026-10-01T10:00:00+08:00',
}

describe('PersonalActionList and PersonalActionDetail', () => {
  test('PersonalActionList keeps the list clean without exposed edit or delete actions', () => {
    const html = renderToStaticMarkup(
      createElement(PersonalActionList, {
        items: [sampleAction],
        self: true,
        active: true,
      }),
    )

    expect(html).toContain('熟铁锅与不粘锅起沙效率实测')
    expect(html).toContain('data-tooltip="支撑 2 条观点"')
    expect(html).not.toContain('>支撑 2 条观点<')
    expect(html).toContain('title="查看行动详情"')
    const titlePos = html.indexOf('熟铁锅与不粘锅起沙效率实测')
    const bodyPos = html.indexOf('厚底不粘锅 6 分钟稳定出沙')
    const supportPos = html.indexOf('data-tooltip="支撑 2 条观点"')
    const timePos = html.indexOf('<time')
    expect(titlePos).toBeLessThan(bodyPos)
    expect(bodyPos).toBeLessThan(supportPos)
    expect(supportPos).toBeLessThan(timePos)
    expect(html).not.toContain('title="编辑行动"')
    expect(html).not.toContain('title="删除行动"')
    expect(html).not.toContain('>编辑<')
    expect(html).not.toContain('>删除<')
  })

  test('PersonalActionDetail renders clean reader layout with edit/delete actions and clickable linked expression cards', () => {
    const client = new QueryClient()
    client.setQueryData(personalActionKeys.detail(sampleAction.uuid), sampleAction)

    const html = renderToStaticMarkup(
      createElement(
        ToastProvider,
        null,
        createElement(
          QueryClientProvider,
          { client },
          createElement(PersonalActionDetail, {
            actionUuid: sampleAction.uuid,
            currentUserUuid: 'user-qiao',
            onBack() {},
            onEdit() {},
            onOpenGraph() {},
            onOpenExpression() {},
          }),
        ),
      ),
    )

    expect(html).toContain('熟铁锅与不粘锅起沙效率实测')
    expect(html).toContain('厚底不粘锅 6 分钟稳定出沙')
    expect(html).toContain('支撑的观点')
    expect(html).toContain('1 条')
    expect(html).toContain('决定汤底浓稠且不糊锅的关键')
    expect(html).toContain('title="查看观点：决定汤底浓稠且不糊锅的关键"')
    expect(html).toContain('一锅番茄面的复盘与引用')
    expect(html).toContain('编辑')
    expect(html).toContain('删除')
    expect(html).not.toContain('以此行动为依据的观点')
    expect(html).not.toContain('支撑 2 条观点')
    expect(html).not.toContain('<textarea')
    const articleHtml = html.match(/<article[\s\S]*?<\/article>/)?.[0] ?? ''
    expect(articleHtml).toContain('熟铁锅与不粘锅起沙效率实测')
    expect(articleHtml).not.toContain('aria-')
  })

  test('PersonalActionDetail hides edit/delete controls and empty linked expressions section for non-authors', () => {
    const emptyLinkedAction = { ...sampleAction, expressionCount: 0, linkedExpressions: [] }
    const client = new QueryClient()
    client.setQueryData(personalActionKeys.detail(emptyLinkedAction.uuid), emptyLinkedAction)

    const visitorHtml = renderToStaticMarkup(
      createElement(
        ToastProvider,
        null,
        createElement(
          QueryClientProvider,
          { client },
          createElement(PersonalActionDetail, {
            actionUuid: emptyLinkedAction.uuid,
            currentUserUuid: 'user-other',
            onBack() {},
            onEdit() {},
            onOpenGraph() {},
            onOpenExpression() {},
          }),
        ),
      ),
    )

    expect(visitorHtml).toContain('熟铁锅与不粘锅起沙效率实测')
    expect(visitorHtml).not.toContain('编辑')
    expect(visitorHtml).not.toContain('删除')
    expect(visitorHtml).not.toContain('支撑的观点')
    expect(visitorHtml).not.toContain('data-linked-expressions')

    const ownerEmptyHtml = renderToStaticMarkup(
      createElement(
        ToastProvider,
        null,
        createElement(
          QueryClientProvider,
          { client },
          createElement(PersonalActionDetail, {
            actionUuid: emptyLinkedAction.uuid,
            currentUserUuid: 'user-qiao',
            onBack() {},
            onEdit() {},
            onOpenGraph() {},
            onOpenExpression() {},
          }),
        ),
      ),
    )

    expect(ownerEmptyHtml).toContain('支撑的观点')
    expect(ownerEmptyHtml).toContain('写观点时选用这条行动作为依据，关联观点会出现在这里。')
  })
})
