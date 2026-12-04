import { describe, expect, test } from 'bun:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { ProfileBiography } from './ProfileBiography.tsx'

const render = (biography, compact = false, markdown = true, summary = false) => renderToStaticMarkup(createElement(ProfileBiography, { biography, compact, markdown, summary }))

describe('Markdown biographies', () => {
  test('renders emoji, emphasis and pictures while keeping text links inert', () => {
    const html = render('🍅 **认真做饭** [一起做饭](#graph?graphUuid=cooking)\n\n第二段经历。\n\n![晚饭](/dinner.jpg)')
    expect(html).toContain('🍅 <strong>认真做饭</strong>')
    expect(html).toContain('一起做饭')
    expect(html).not.toContain('<a ')
    expect(html).toContain('第二段经历。')
    expect(html).toContain('src="/dinner.jpg"')
    expect(html).toContain('查看图片：晚饭')
  })

  test('summary biographies use filtered plain text even when markdown is enabled', () => {
    const html = render('![封面][cover]\n\n🍅 **乔** [一起做饭][graph] ![配图](/extra.jpg)\n\n第二段不进卡片。\n\n[cover]: /cover.jpg\n[graph]: #graph?graphUuid=cooking', true, true, true)
    expect(html).toContain('乔')
    expect(html).toContain('一起做饭')
    expect(html).not.toContain('<strong>')
    expect(html).not.toContain('<a ')
    expect(html).not.toContain('<img')
    expect(html).not.toContain('**')
    expect(html).not.toContain('[cover]')
    expect(html).toContain('第二段不进卡片')
  })

  test('compact profile cards render markdown when enabled', () => {
    const html = render('**乔**\n\n[一起做饭](#graph?graphUuid=cooking)', true, true)
    expect(html).toContain('<strong>乔</strong>')
    expect(html).toContain('一起做饭')
    expect(html).not.toContain('**')
  })

  test('image-only, plain-text and unset biographies remain valid', () => {
    const imageOnly = render('![封面][cover]\n\n[cover]: /cover.jpg', true, true, true)
    expect(imageOnly).not.toContain('<img')
    expect(imageOnly).not.toContain('[cover]')
    expect(render('普通简介', true)).toContain('普通简介')
    expect(render('   ')).toContain('该用户没有更多想表达的事情。')
  })

  test('plain mode strips markdown markers and keeps one-line compact text', () => {
    const html = render('**粗体**\n\n# 标题\n\n- 列表\n\n[链接](https://example.com)', false, false)
    expect(html).toContain('粗体')
    expect(html).toContain('标题')
    expect(html).toContain('列表')
    expect(html).toContain('链接')
    expect(html).not.toContain('**')
    expect(html).not.toContain('<strong>')
    expect(html).not.toContain('<a ')
    expect(render('第一段\n第二段', true, false)).not.toContain('\n')
  })

  test('neither full nor compact biographies linkify URLs, emails, references or linked images', () => {
    const biography = '[站内](#my) [网页](https://example.com) [邮箱](mailto:hello@example.com) <https://example.com/path> https://example.com/bare www.example.com hello@example.com [引用][page] [![配图](/photo.jpg)](https://example.com/image-target)\n\n[page]: /elsewhere'
    for (const compact of [false, true]) {
      const html = render(biography, compact)
      expect(html).not.toContain('<a ')
      expect(html).not.toContain('href=')
      expect(html).toContain('站内')
      expect(html).toContain('hello@example.com')
      expect(html).toContain('src="/photo.jpg"')
      if (compact) {
        expect(html).toContain('record-document-figure-static')
        expect(html).not.toContain('查看图片：配图')
      } else {
        expect(html).toContain('查看图片：配图')
      }
    }
  })
})
