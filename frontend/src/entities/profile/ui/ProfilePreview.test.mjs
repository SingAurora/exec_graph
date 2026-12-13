import { describe, expect, test } from 'bun:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { ProfilePreview, ProfilePreviewCard } from './ProfilePreview.tsx'

const profile = {
  uuid: 'user /乔',
  id: 'user /乔',
  name: '乔',
  avatar: '',
  gender: 'unknown',
  email: 'private@example.com',
  bio: '**认真吃饭**\n\n[外部链接](https://example.com)',
  location: {
    code: '350206',
    provinceCode: '350000',
    province: '福建省',
    cityCode: '350200',
    city: '厦门市',
    districtCode: '350206',
    district: '湖里区',
  },
}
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
    expect(html).toContain('乔')
    expect(html).toContain('福建省')
    expect(html).toContain('认真吃饭')
    expect(html).not.toContain('href="https://example.com"')
    expect(html).not.toContain(profile.email)
  })

  test('renders static expression, action and citation icon stats below location and before biography when stats are supplied', () => {
    const html = renderCard({ stats: { expressions: 12, actions: 34, citations: 8 } })
    expect(html.match(/<a /g)).toHaveLength(1)
    expect(html).not.toContain('&amp;tab=expressions')
    expect(html).not.toContain('&amp;tab=actions')
    expect(html).toContain('data-tooltip="12 条观点"')
    expect(html).toContain('data-tooltip="34 条行动"')
    expect(html).toContain('data-tooltip="8 次被引用"')

    const locationIndex = html.indexOf('福建省')
    const exprIndex = html.indexOf('12 条观点')
    const actionIndex = html.indexOf('34 条行动')
    const citationIndex = html.indexOf('8 次被引用')
    const bioIndex = html.indexOf('认真吃饭')

    expect(locationIndex).toBeGreaterThan(-1)
    expect(exprIndex).toBeGreaterThan(locationIndex)
    expect(actionIndex).toBeGreaterThan(exprIndex)
    expect(citationIndex).toBeGreaterThan(actionIndex)
    expect(bioIndex).toBeGreaterThan(citationIndex)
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
