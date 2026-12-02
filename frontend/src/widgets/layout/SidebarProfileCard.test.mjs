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
  location: { code: '350206' },
}

const renderCard = (profileOverrides = {}, stats = { expressions: 12, actions: 34 }) =>
  renderToStaticMarkup(
    createElement(SidebarProfileCard, {
      profile: { ...baseProfile, ...profileOverrides },
      stats,
    }),
  )

describe('SidebarProfileCard', () => {
  test('merges avatar, name and location into one profile link alongside two stat links', () => {
    const html = renderCard()
    const profileHref = `#profile?userUuid=${encodeURIComponent(baseProfile.uuid)}`

    expect(html.match(/<a /g)).toHaveLength(3)
    expect(html).toContain(`href="${profileHref}"`)
    expect(html).toContain('title="查看乔的主页"')
    expect(html).toContain('>主页<')
    expect(html).toContain('乔')
    expect(html).toContain('福建省')
  })

  test('renders symmetrical two-column stats for expressions and actions', () => {
    const html = renderCard({}, { expressions: 12, actions: 34 })
    const profileHref = `#profile?userUuid=${encodeURIComponent(baseProfile.uuid)}`

    expect(html).toContain('grid-cols-2')
    expect(html).not.toContain('grid-cols-3')
    expect(html).toContain(`href="${profileHref}&amp;tab=expressions"`)
    expect(html).toContain(`href="${profileHref}&amp;tab=actions"`)
    expect(html).toContain('>12<')
    expect(html).toContain('>表达<')
    expect(html).toContain('>34<')
    expect(html).toContain('>行动<')
  })

  test('clamps non-empty bio summaries to two lines and omits empty or image-only bios', () => {
    const withBio = renderCard()
    expect(withBio).toContain('line-clamp-2')
    expect(withBio).toContain('认真吃饭 每天记录一件小事。')
    expect(withBio).not.toContain('<strong>')

    const emptyBio = renderCard({ bio: '   ' })
    expect(emptyBio).not.toContain('该用户没有更多想表达的事情。')
    expect(emptyBio).not.toContain('profile-biography')

    const imageOnlyBio = renderCard({ bio: '![封面][cover]\n\n[cover]: /cover.jpg' })
    expect(imageOnlyBio).not.toContain('该用户没有更多想表达的事情。')
    expect(imageOnlyBio).not.toContain('profile-biography')
  })
})
