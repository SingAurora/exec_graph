import { describe, expect, test } from 'bun:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ProfileSkillsSection } from './ProfileSkillsSection.tsx'

function renderWithQuery(node) {
  const client = new QueryClient()
  return renderToStaticMarkup(createElement(QueryClientProvider, { client }, node))
}

describe('ProfileSkillsSection', () => {
  test('hides completely when user has no skills', () => {
    const html = renderWithQuery(createElement(ProfileSkillsSection, { skills: [], currentUserUuid: 'u1' }))
    expect(html).toBe('')
  })

  test('renders skill cards with usage counts and summaries', () => {
    const html = renderWithQuery(createElement(ProfileSkillsSection, {
      currentUserUuid: 'u1',
      skills: [
        {
          uuid: '11111111-1111-4111-8111-111111111111',
          userUuid: 'u1',
          name: 'genshin-quest-guide',
          summary: '原神逐关伴游攻略规范',
          version: 2,
          usageCount: 3,
          createdAt: '2026-12-27T10:00:00+08:00',
          updatedAt: '2026-12-27T12:00:00+08:00',
        },
      ],
    }))
    expect(html).toContain('data-profile-skills="true"')
    expect(html).toContain('genshin-quest-guide')
    expect(html).toContain('原神逐关伴游攻略规范')
    expect(html).toContain('3 次行动')
  })
})
