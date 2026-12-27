import { Compass, LogIn, LogOut, Moon, Sun, type LucideIcon } from 'lucide-react'
import type { AppView } from '../../shared/lib/navigation'
import { Brand } from '../../shared/ui/Brand'

export type MobileNavItem = {
  view: AppView
  label: string
  icon: LucideIcon
}

/** 移动端吸顶精简栏（已登录态）：展示品牌标识与主题切换 / 退出登录。 */
export function MobileTopBar({
  theme,
  loading,
  onToggleTheme,
  onLogout,
}: {
  theme: 'light' | 'dark'
  loading?: boolean
  onToggleTheme: () => void
  onLogout?: () => void
}) {
  return (
    <header
      className="sticky top-0 z-30 -mx-4 hidden items-center justify-between gap-3 border-b border-line/85 bg-paper/92 px-4 py-2.5 backdrop-blur-md max-[768px]:flex"
      data-mobile-top-bar
    >
      <a className="inline-flex shrink-0 items-center rounded-sm" href="#my" title="引序 我的">
        <Brand />
      </a>
      <div className="flex shrink-0 items-center gap-1">
        <button
          type="button"
          className="inline-flex size-9 items-center justify-center rounded-lg border-0 bg-transparent text-muted transition hover:bg-soft hover:text-signal"
          title={theme === 'dark' ? '切换浅色模式' : '切换深色模式'}
          onClick={onToggleTheme}
        >
          {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
        </button>
        {!loading && onLogout && (
          <button
            type="button"
            className="inline-flex size-9 items-center justify-center rounded-lg border-0 bg-transparent text-muted transition hover:bg-soft hover:text-coral"
            title="退出登录"
            onClick={onLogout}
          >
            <LogOut size={18} />
          </button>
        )}
      </div>
    </header>
  )
}

/** 移动端底部固定 Tab 导航栏（已登录态）：六大一级入口一键直达并支持安全区留白。 */
export function MobileBottomNav({
  items,
  activeView,
  followingUnreadCount = 0,
}: {
  items: MobileNavItem[]
  activeView: AppView
  followingUnreadCount?: number
}) {
  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-30 hidden grid-cols-6 border-t border-line/85 bg-surface/95 px-1 pt-1.5 pb-[calc(0.375rem+env(safe-area-inset-bottom))] backdrop-blur-md max-[768px]:grid"
      data-mobile-bottom-nav
    >
      {items.map(({ view, label, icon: Icon }) => {
        const active = activeView === view
        return (
          <a
            key={view}
            href={`#${view}`}
            data-active={active ? 'true' : undefined}
            className={`relative flex flex-col items-center justify-center gap-0.5 rounded-lg py-1 text-[11px] leading-4 transition ${active ? 'font-semibold text-signal' : 'font-medium text-muted hover:text-ink'}`}
          >
            <span className="relative inline-flex items-center justify-center">
              <Icon size={19} strokeWidth={active ? 2.1 : 1.75} />
              {view === 'following' && followingUnreadCount > 0 && (
                <span
                  className="absolute -right-2.5 -top-1.5 inline-flex min-w-4 items-center justify-center rounded-full bg-coral px-1 py-px text-[10px] font-semibold leading-none text-white tabular-nums"
                  data-mobile-following-unread-badge
                >
                  {followingUnreadCount > 99 ? '99+' : followingUnreadCount}
                </span>
              )}
            </span>
            <span className="truncate">{label}</span>
          </a>
        )
      })}
    </nav>
  )
}

/** 移动端吸顶精简栏（未登录访客态）：品牌标识、发现入口与快捷登录按钮。 */
export function GuestMobileTopBar({
  isDiscoveryRoute,
  onLogin,
}: {
  isDiscoveryRoute: boolean
  onLogin: () => void
}) {
  return (
    <header
      className="sticky top-0 z-30 -mx-4 hidden items-center justify-between gap-3 border-b border-line/85 bg-paper/92 px-4 py-2.5 backdrop-blur-md max-[768px]:flex"
      data-mobile-guest-top-bar
    >
      <a className="inline-flex shrink-0 items-center rounded-sm" href="#home" title="引序 公开内容">
        <Brand />
      </a>
      <div className="flex shrink-0 items-center gap-2">
        {!isDiscoveryRoute && (
          <a
            href="#home"
            className="inline-flex h-8 items-center gap-1 rounded-full border border-line bg-surface px-3 text-xs font-medium text-ink transition hover:border-signal/40 hover:text-signal"
          >
            <Compass size={14} />
            发现
          </a>
        )}
        <button
          type="button"
          className="primary-button !h-8 !px-3.5 !text-xs"
          onClick={onLogin}
          title="登录引序"
        >
          <LogIn size={14} />
          登录
        </button>
      </div>
    </header>
  )
}
