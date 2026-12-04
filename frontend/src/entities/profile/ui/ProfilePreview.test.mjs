import { describe, expect, test } from 'bun:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { ProfilePreview, ProfilePreviewCard } from './ProfilePreview.tsx'

const profile = { uuid: 'user /乔', id: 'user /乔', name: '乔', avatar: '', gender: 'unknown', email: 'private@example.com', bio: '**认真吃饭**\n\n[外部链接](https://example.com)' }
const renderCard = (props = {}) => renderToStaticMarkup(createElement(ProfilePreviewCard, { profile, userUuid: profile.uuid, ...props }))

describe('public profile preview', () => {
  test('the identity links directly to the profile while keeping the hover card closed by default and hiding private account data', () => {
    const html = renderToStaticMarkup(createElement(ProfilePreview, { profile, userUuid: profile.uuid }, profile.name))
    expect(html).toContain(`href="#profile?userUuid=${encodeURIComponent(profile.uuid)}"`)
    expect(html).toContain('data-state="closed"')
    expect(html).not.toContain('title="查看乔的资料"')
    expect(html).not.toContain(profile.email)
  })

  test('merges avatar, homepage hint and name into one encoded profile link without leaking private account data', () => {
    const html = renderCard()
    expect(html.match(/<a /g)).toHaveLength(1)
    expect(html).toContain(`href="#profile?userUuid=${encodeURIComponent(profile.uuid)}"`)
    expect(html).toContain('title="查看乔的主页"')
    expect(html).toContain('>主页<')
    expect(html).toContain('认真吃饭')
    expect(html).not.toContain('href="https://example.com"')
    expect(html).not.toContain(profile.email)
  })

  test('renders markdown biography when the profile enables it and keeps images non-zoomable', () => {
    const html = renderCard({ profile: { ...profile, bioMarkdown: true, bio: '**认真吃饭**\n\n![配图](/photo.jpg)' } })
    expect(html).toContain('<strong>认真吃饭</strong>')
    expect(html).not.toContain('**认真吃饭**')
    expect(html).toContain('src="/photo.jpg"')
    expect(html).toContain('record-document-figure-static')
    expect(html).not.toContain('查看图片：')
  })

  test('preserves graph return context in the profile link', () => {
    const href = '#profile?userUuid=jo&fromGraph=cooking&fromTab=explore'
    expect(renderCard({ href })).toContain('href="' + href.replaceAll('&', '&amp;') + '"')
  })

  test('missing profiles retain a usable identity and profile destination', () => {
    const html = renderCard({ profile: undefined, userUuid: 'unknown-user' })
    expect(html).toContain('查看unknown-user的主页')
    expect(html).toContain('href="#profile?userUuid=unknown-user"')
  })

  test('omits empty biography without showing placeholder copy', () => {
    const html = renderCard({ profile: { ...profile, bio: ' ' } })
    expect(html).not.toContain('该用户没有更多想表达的事情。')
    expect(html).not.toContain('profile-biography')
  })
})
