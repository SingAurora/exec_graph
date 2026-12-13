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
  test('renders avatar and cover as ordinary stacked profile fields with disabled default buttons when unset', () => {
    const html = renderSettings()

    expect(html).toContain('公开资料')
    expect(html).toContain('个人头像')
    expect(html).toContain('主页头图')
    expect(html).toContain('上传头像')
    expect(html).toContain('上传头图')
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>.*使用文字头像<\/button>/)
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>.*使用默认头图<\/button>/)
    // 顶部 Tab 栏固定在滚动容器之外，且初始未改动时禁用重置与保存按钮
    const tabPos = html.indexOf('个人资料')
    const scrollPos = html.indexOf('overflow-y-auto overscroll-contain list-scroll')
    expect(tabPos).toBeGreaterThan(-1)
    expect(scrollPos).toBeGreaterThan(tabPos)
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>重置<\/button>/)
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>保存资料<\/button>/)
  })

  test('enables text avatar and default cover buttons when custom images are present', () => {
    const html = renderSettings({
      ...baseProfile,
      avatar: 'https://example.com/avatar.png',
      backgroundImage: 'https://example.com/cover.png',
    })

    expect(html).toContain('更换头像')
    expect(html).toContain('更换头图')
    expect(html).not.toMatch(/<button[^>]*disabled=""[^>]*>.*使用文字头像<\/button>/)
    expect(html).not.toMatch(/<button[^>]*disabled=""[^>]*>.*使用默认头图<\/button>/)
  })
})
