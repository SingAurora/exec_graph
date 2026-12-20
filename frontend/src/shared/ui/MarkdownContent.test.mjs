import { describe, expect, test } from 'bun:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MarkdownContent } from './MarkdownContent.tsx'

const render = (markdown, images = []) => renderToStaticMarkup(createElement(MarkdownContent, { markdown, images }))
const imageSources = (html) => [...html.matchAll(/<img\b[^>]*\bsrc="([^"]+)"/g)].map((match) => match[1])

describe('document images', () => {
  test('ordinary documents keep navigable links by default', () => {
    expect(render('[查看来源](https://example.com/source)')).toContain('href="https://example.com/source"')
  })
  test('keeps inline images between the original paragraphs and appends unattached images', () => {
    const html = render('开始\n\n![过程](/inline.jpg)\n\n结束', [
      { url: '/inline.jpg', alt: '过程' }, { url: '/extra.jpg', alt: '附图' },
    ])
    expect(imageSources(html)).toEqual(['/inline.jpg', '/extra.jpg'])
    expect(html.indexOf('开始')).toBeLessThan(html.indexOf('src="/inline.jpg"'))
    expect(html.indexOf('src="/inline.jpg"')).toBeLessThan(html.indexOf('结束'))
    expect(html.indexOf('结束')).toBeLessThan(html.indexOf('src="/extra.jpg"'))
  })

  test('recognizes reference-style images without appending them a second time', () => {
    const html = render('![过程][Photo]\n\n[photo]: /reference.jpg', [{ url: '/reference.jpg', alt: '附件' }])
    expect(imageSources(html)).toEqual(['/reference.jpg'])
  })

  test('an ordinary link does not suppress an image attachment', () => {
    expect(imageSources(render('[原图](/photo.jpg)', [{ url: '/photo.jpg', alt: '附图' }]))).toEqual(['/photo.jpg'])
  })

  test('preserves intentionally repeated images and attachment order', () => {
    const images = [{ url: '/same.jpg', alt: '第一张' }, { url: '/same.jpg', alt: '第二张' }]
    expect(imageSources(render('正文', images))).toEqual(['/same.jpg', '/same.jpg'])
    expect(imageSources(render('![第一张](/same.jpg) ![第二张](/same.jpg)', images))).toEqual(['/same.jpg', '/same.jpg'])
  })

  test('does not turn image-looking code into a document image', () => {
    expect(imageSources(render('`![示例](/photo.jpg)`', [{ url: '/photo.jpg', alt: '附图' }]))).toEqual(['/photo.jpg'])
  })

  test('wraps GFM tables for horizontal scrolling and renders headings, blockquotes, rules, and task lists', () => {
    const html = render([
      '#### 小标题',
      '',
      '> 一段引用',
      '',
      '- [x] 已完成任务',
      '- 普通列表',
      '',
      '---',
      '',
      '| 列一 | 列二 |',
      '| --- | --- |',
      '| 内容 A | 内容 B |',
    ].join('\n'))

    expect(html).toContain('<h4>小标题</h4>')
    expect(html).toContain('<blockquote>')
    expect(html).toContain('<hr/>')
    expect(html).toContain('contains-task-list')
    expect(html).toContain('type="checkbox"')
    expect(html).toContain('<div class="record-markdown-table"><table>')
  })

  test('renders localImageUrls override for internal media URLs so unsaved blob previews survive markdown URL sanitization', () => {
    const assetUuid = '11111111-1111-4111-8111-111111111111'
    const internalUrl = `/api/commands/media/file?assetUuid=${assetUuid}`
    const html = renderToStaticMarkup(createElement(MarkdownContent, {
      markdown: `![截图](asset:${assetUuid})`,
      images: [{ assetUuid, url: internalUrl, alt: '截图' }],
      localImageUrls: { [internalUrl]: 'blob:http://localhost:5173/preview-1' },
      privateMedia: true,
    }))
    expect(imageSources(html)).toEqual(['blob:http://localhost:5173/preview-1'])
  })

  test('renders paper-style [X1] and [Y1] inline citation superscripts while keeping unmatched brackets plain', () => {
    const html = renderToStaticMarkup(createElement(MarkdownContent, {
      markdown: '风车在雨天转速明显加快[X1]，印证了前人观察[Y1]，但未命中[X9]保持原样。',
      citationRefs: {
        X1: { code: 'X1', kind: 'action', title: '风起地雨天观测', summary: '风车转速变快', targetId: 'ref-X1' },
        Y1: { code: 'Y1', kind: 'citation', title: '天气联动分析', authorName: '林深', stance: 'adopt', summary: '延续观察', targetId: 'ref-Y1' },
      },
    }))
    expect(html).toContain('data-inline-citation="X1"')
    expect(html).toContain('data-inline-citation="Y1"')
    expect(html).toContain('未命中[X9]保持原样')
    expect(html).not.toContain('data-inline-citation="X9"')
  })
})
