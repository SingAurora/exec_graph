import { describe, expect, test } from 'bun:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { ActionPostList } from '../../action-posts/ui/ActionPostList.tsx'
import { MarkReadButton } from './MarkReadButton.tsx'

const makeNode = (uuid, number) => ({
  uuid,
  graphUuid: 'graph-1',
  number,
  authorUuid: 'user-1',
  title: `表达 ${number}`,
  expressionTitle: `表达 ${number}`,
  expressionMarkdown: `表达内容 ${number}`,
  markdown: `行动 ${number}`,
  images: [],
  conversation: [],
  createdAt: `2026-10-0${number}T00:00:00+08:00`,
})

describe('MarkReadButton', () => {
  test('renders lightweight button without aria attributes', () => {
    const html = renderToStaticMarkup(createElement(MarkReadButton, { onMarkRead() {} }))
    expect(html).toContain('type="button"')
    expect(html).toContain('title="标为已读"')
    expect(html).toContain('已读')
    expect(html).not.toContain('aria-')
  })

  test('renders only for unread items in ActionPostList without nesting buttons', () => {
    const unreadNode = makeNode('node-unread', 1)
    const readNode = makeNode('node-read', 2)
    const nodes = [unreadNode, readNode]
    const users = [{
      uuid: 'user-1',
      name: '作者甲',
      avatar: '',
      backgroundImage: '',
      bio: '',
      gender: 'unknown',
    }]
    const unreadSet = new Set(['node-unread'])

    const html = renderToStaticMarkup(createElement(ActionPostList, {
      nodes,
      actions: nodes,
      users,
      mode: 'expression',
      unreadNodeUuids: unreadSet,
      onExplore() {},
      renderTrailing: (node) => unreadSet.has(node.uuid)
        ? createElement(MarkReadButton, { onMarkRead() {} })
        : null,
    }))

    const unreadArticle = html.match(/<article[^>]*data-node-id="node-unread"[\s\S]*?<\/article>/)?.[0] ?? ''
    const readArticle = html.match(/<article[^>]*data-node-id="node-read"[\s\S]*?<\/article>/)?.[0] ?? ''

    expect(unreadArticle).toContain('title="标为已读"')
    expect(unreadArticle.match(/<button\b/g)).toHaveLength(3)
    expect(unreadArticle.match(/<\/button>/g)).toHaveLength(3)
    expect(unreadArticle).not.toMatch(/<button\b[^>]*>(?:(?!<\/button>)[\s\S])*<button\b/)

    expect(readArticle).not.toContain('title="标为已读"')
    expect(readArticle.match(/<button\b/g)).toHaveLength(2)
  })
})
