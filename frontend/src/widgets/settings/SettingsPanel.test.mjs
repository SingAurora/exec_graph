import { describe, expect, test } from 'bun:test'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { ToastProvider } from '../../shared/ui/toast/Toast.tsx'
import { TooltipProvider } from '../../shared/ui/tooltip/Tooltip.tsx'
import { SettingsPanel } from './SettingsPanel.tsx'

const baseProfile = {
  uuid: 'user-1',
  name: '乔',
  avatar: '',
  backgroundImage: '',
  bio: '',
  gender: 'unknown',
  email: 'qiao@example.com',
  isTestAccount: false,
}

const renderSettings = (profile = baseProfile) => renderToStaticMarkup(
  createElement(
    QueryClientProvider,
    { client: new QueryClient() },
    createElement(
      TooltipProvider,
      null,
      createElement(
        ToastProvider,
        null,
        createElement(SettingsPanel, {
          profile,
          onSave() {},
        }),
      ),
    ),
  ),
)

describe('SettingsPanel profile identity & form layout', () => {
  test('renders split identity and profile sections with disabled default buttons when unset', () => {
    const html = renderSettings()

    expect(html).toContain('个人形象')
    expect(html).toContain('公开资料')
    expect(html).toContain('个人头像')
    expect(html).toContain('主页头图')
    expect(html).toContain('文字头像')
    expect(html).toContain('默认头图')
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>.*使用文字头像<\/button>/)
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>.*使用默认头图<\/button>/)
  })

  test('enables text avatar and default cover buttons when custom images are present', () => {
    const html = renderSettings({
      ...baseProfile,
      avatar: 'https://example.com/avatar.png',
      backgroundImage: 'https://example.com/cover.png',
    })

    expect(html).toContain('自定义头像')
    expect(html).toContain('自定义头图')
    expect(html).toContain('更换头像')
    expect(html).toContain('更换头图')
    expect(html).not.toMatch(/<button[^>]*disabled=""[^>]*>.*使用文字头像<\/button>/)
    expect(html).not.toMatch(/<button[^>]*disabled=""[^>]*>.*使用默认头图<\/button>/)
  })
})
