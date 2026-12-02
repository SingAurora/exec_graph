import { describe, expect, test } from 'bun:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { ToastProvider } from '../../shared/ui/toast/Toast.tsx'
import { AuthScreen } from './AuthScreen.tsx'

const renderAuth = (view) => {
  const html = renderToStaticMarkup(
    createElement(ToastProvider, null, createElement(AuthScreen, { view })),
  )
  return html.match(/<main[\s\S]*?<\/main>/)?.[0] ?? ''
}

describe('AuthScreen', () => {
  test('renders centered single-column layout without split photo scene or asymmetric corner doodle', () => {
    const html = renderAuth('login')

    expect(html).toContain('auth-layout')
    expect(html).toContain('auth-card')
    expect(html).toContain('引序')
    expect(html).toContain('先有行动，再有表达')
    expect(html).not.toContain('app-backdrop')
    expect(html).not.toContain('auth-scene')
    expect(html).not.toContain('<img')
    expect(html).not.toContain('aria-')
  })

  test('renders login fields and links without nickname or verification code', () => {
    const html = renderAuth('login')

    expect(html).toContain('欢迎回来')
    expect(html).toContain('忘记密码？')
    expect(html).toContain('注册账号')
    expect(html).not.toContain('name="nickname"')
    expect(html).not.toContain('name="code"')
    expect(html).not.toContain('aria-')
  })

  test('renders register fields with nickname, verification code, and login link', () => {
    const html = renderAuth('register')

    expect(html).toContain('创建账号')
    expect(html).toContain('name="nickname"')
    expect(html).toContain('name="code"')
    expect(html).toContain('返回登录')
    expect(html).not.toContain('aria-')
  })

  test('renders forgot password fields with verification code, new password, and login link', () => {
    const html = renderAuth('forgot')

    expect(html).toContain('找回密码')
    expect(html).toContain('name="code"')
    expect(html).toContain('新密码')
    expect(html).toContain('返回登录')
    expect(html).not.toContain('name="nickname"')
    expect(html).not.toContain('aria-')
  })
})
