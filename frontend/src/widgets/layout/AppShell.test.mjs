import { describe, expect, test } from 'bun:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { AppShell } from './AppShell.tsx'

function renderShell(activeView) {
  return renderToStaticMarkup(createElement(
    AppShell,
    { activeView, graphTitle: '一锅番茄面的复盘与引用' },
    createElement('div', null, 'content'),
  ))
}

describe('AppShell sidebar active navigation highlight', () => {
  test('does not falsely highlight 我的 on graph, expression-compose, problem, or action routes', () => {
    for (const view of ['graph', 'expression-compose', 'problem', 'action', 'profile']) {
      const html = renderShell(view)
      expect(html).not.toContain('bg-soft font-semibold text-signal')
    }
  })

  test('highlights 发现 on home and graph-search, and 我的 on my and personal action create/edit', () => {
    const homeHtml = renderShell('home')
    expect(homeHtml).toContain('bg-soft font-semibold text-signal" href="#home"')

    const searchHtml = renderShell('graph-search')
    expect(searchHtml).toContain('bg-soft font-semibold text-signal" href="#home"')

    const myHtml = renderShell('my')
    expect(myHtml).toContain('bg-soft font-semibold text-signal" href="#my"')

    const createActionHtml = renderShell('action-create')
    expect(createActionHtml).toContain('bg-soft font-semibold text-signal" href="#my"')
  })

  test('renders mobile top bar and bottom tab navigation with unread badge for following', () => {
    const html = renderToStaticMarkup(createElement(
      AppShell,
      { activeView: 'following', followingUnreadCount: 7 },
      createElement('div', null, 'content'),
    ))
    expect(html).toContain('data-mobile-top-bar')
    expect(html).toContain('data-mobile-bottom-nav')
    expect(html).toContain('data-mobile-following-unread-badge')
    expect(html).toContain('href="#following" data-active="true"')
    expect(html).toContain('>7<')
  })
})
