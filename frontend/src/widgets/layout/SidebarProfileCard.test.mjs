import { describe, expect, test } from 'bun:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { SidebarProfileCard } from './SidebarProfileCard.tsx'

const baseProfile = {
  uuid: 'user /乔',
  id: 'user /乔',
  name: '乔',
  avatar: '',
  gender: 'unknown',
  email: 'private@example.com',
  bio: '**认真吃饭**\n\n每天记录一件小事。',
  bioMarkdown: true,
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

const renderCard = (profileOverrides = {}, stats = { expressions: 12, actions: 34, citations: 8 }) =>
  renderToStaticMarkup(
    createElement(SidebarProfileCard, {
      profile: { ...baseProfile, ...profileOverrides },
      stats,
    }),
  )

describe('SidebarProfileCard', () => {
  test('renders one profile link and static icon stats row below location and before biography', () => {
    const html = renderCard()
    const profileHref = `#profile?userUuid=${encodeURIComponent(baseProfile.uuid)}`

    expect(html.match(/<a /g)).toHaveLength(1)
    expect(html).toContain(`href="${profileHref}"`)
    expect(html).toContain('title="查看乔的主页"')
    expect(html).toContain('>主页<')
    expect(html).toContain('乔')
    expect(html).toContain('福建省')
    expect(html).not.toContain('&amp;tab=expressions')
    expect(html).not.toContain('&amp;tab=actions')
    expect(html).toContain('data-tooltip="12 条观点"')
    expect(html).toContain('data-tooltip="34 条行动"')
    expect(html).toContain('data-tooltip="8 次被引用"')
    expect(html).not.toContain('border-t border-line/60 pt-2.5')
    expect(html).not.toContain('grid-cols-2')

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

  test('renders real compact markdown in a height-capped container and keeps image-only markdown bios visible', () => {
    const withBio = renderCard()
    expect(withBio).toContain('max-h-[clamp(160px,28dvh,260px)]')
    expect(withBio).toContain('overflow-hidden')
    expect(withBio).toContain('<strong>认真吃饭</strong>')
    expect(withBio).toContain('每天记录一件小事。')
    expect(withBio).not.toContain('line-clamp-2')

    const imageOnlyMarkdown = renderCard({ bio: '![封面][cover]\n\n[cover]: /cover.jpg', bioMarkdown: true })
    expect(imageOnlyMarkdown).toContain('profile-biography')
    expect(imageOnlyMarkdown).toContain('src="/cover.jpg"')
    expect(imageOnlyMarkdown).toContain('record-document-figure-static')
    expect(imageOnlyMarkdown).not.toContain('查看图片：')
    expect(imageOnlyMarkdown).not.toContain('tabindex="0"')
  })

  test('omits empty bios and image-only plain bios without placeholder copy', () => {
    const emptyBio = renderCard({ bio: '   ' })
    expect(emptyBio).not.toContain('该用户没有更多想表达的事情。')
    expect(emptyBio).not.toContain('profile-biography')

    const imageOnlyPlain = renderCard({ bio: '![封面][cover]\n\n[cover]: /cover.jpg', bioMarkdown: false })
    expect(imageOnlyPlain).not.toContain('该用户没有更多想表达的事情。')
    expect(imageOnlyPlain).not.toContain('profile-biography')

    const plainTextBio = renderCard({ bio: '**认真吃饭**\n\n每天记录一件小事。', bioMarkdown: false })
    expect(plainTextBio).toContain('profile-biography')
    expect(plainTextBio).toContain('认真吃饭')
    expect(plainTextBio).not.toContain('<strong>')
  })
})
