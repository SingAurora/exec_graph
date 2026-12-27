import {Bookmark, Compass, Home, Inbox, LogOut, Moon, Plug, Settings2, Sun, UserRound} from 'lucide-react'
import type {ReactNode} from 'react'
import type {AppView} from '../../shared/lib/navigation'
import type {UserProfile} from '../../entities/profile/model/types'
import {BackButton} from '../../shared/ui/navigation/BackButton'
import {Brand} from '../../shared/ui/Brand'
import {SidebarProfileCard, type SidebarProfileStats} from './SidebarProfileCard'
import {AppBackdrop} from './AppBackdrop'
import {MobileBottomNav, MobileTopBar} from './MobileChrome'
import {useAppearanceStore} from '../../features/appearance/model/appearance-store'

type AppShellProps = {
    /** 当前用户；加载态允许为空。 */
    profile?: UserProfile
    /** 侧栏展示的行动和表达统计。 */
    profileStats?: SidebarProfileStats
    /** 当前页面，用于导航高亮和标题。 */
    activeView: AppView
    loading?: boolean
    onLogout?: () => void
    /** 页面级返回入口；图详情和普通页面放置位置不同。 */
    backAction?: { label: string; onBack: () => void }
    /** 图详情页使用图名称作为标题。 */
    graphTitle?: string
    /** 左侧边栏底部的上下文卡片（如引文图简介卡）；传入时替换默认个人资料卡。 */
    sidebarExtra?: ReactNode
    /** 「关注」页未读消息数（观点 + 引用）；大于 0 时在左侧「关注」菜单显示未读数字角标。 */
    followingUnreadCount?: number
    /** 当前业务页面；由 App 按路由决定具体内容。 */
    children: ReactNode
}

/** 左侧全局导航；子页面通过 globalView 映射回所属父级。 */
const globalNavigation: { view: AppView; label: string; icon: typeof Home }[] = [
    {view: 'my', label: '我的', icon: UserRound},
    {view: 'home', label: '发现', icon: Compass},
    {view: 'following', label: '关注', icon: Bookmark},
    {view: 'drafts', label: '草稿', icon: Inbox},
    {view: 'mcp', label: 'MCP', icon: Plug},
    {view: 'settings', label: '设置', icon: Settings2},
]

type BackAction = { label: string; onBack: () => void }

/** 图详情使用自己的 GraphHeader，返回按钮单独放在主内容区左侧，移动端转为流式行内按钮避免越界。 */
function GraphBackButton({action}: { action: BackAction }) {
    return (
        <div className="absolute -left-[42px] top-[30px] z-10 max-[768px]:static max-[768px]:mb-2">
            <BackButton label={action.label} onBack={action.onBack}/>
        </div>
    )
}

/** 普通页面共用标题栏；桌面端返回按钮外挂标题左侧，移动端行内排列不越界。 */
function PageHeader({title, backAction}: { title: string; backAction?: BackAction }) {
    return (
        <header className="flex min-h-[66px] shrink-0 items-center border-b border-line max-[768px]:min-h-[52px]">
            <div className="relative min-w-0 max-[768px]:flex max-[768px]:items-center max-[768px]:gap-2">
                {backAction && (
                    <div className="absolute right-full top-1/2 mr-2.5 flex -translate-y-1/2 max-[768px]:static max-[768px]:mr-0 max-[768px]:shrink-0 max-[768px]:translate-y-0">
                        <BackButton label={backAction.label} onBack={backAction.onBack}/>
                    </div>
                )}
                <h1 className="text-[22px] font-semibold tracking-tight max-[768px]:truncate max-[768px]:text-lg">{title}</h1>
            </div>
        </header>
    )
}

/** 应用外壳：左侧导航和本人资料、顶部标题与返回入口；children 是当前业务页面。 */
export function AppShell({
                             profile,
                             profileStats,
                             activeView,
                             loading = false,
                             onLogout,
                             backAction,
                             graphTitle,
                             sidebarExtra,
                             followingUnreadCount = 0,
                             children
                         }: AppShellProps) {
    const theme = useAppearanceStore((state) => state.theme)
    const toggleTheme = useAppearanceStore((state) => state.toggleTheme)
    // 仅将明确归属某一级栏目的页面映射到对应父级高亮：图搜索归“发现”，个人行动创建/编辑归“我的”；
    // 公共二级详情与写作页（引文图/问题/行动详情/写观点/他人主页）不高亮无关的“我的”。
    const globalView = activeView === 'graph-search'
        ? 'home'
        : activeView === 'action-create' || activeView === 'action-edit'
            ? 'my'
            : activeView
    // 每个 AppView 都必须有标题，新增路由时由 TypeScript 提醒补齐。
    const pageTitle: Record<AppView, string> = {
        my: '我的',
        following: '关注',
        home: '发现',
        drafts: '草稿',
        mcp: 'MCP',
        settings: '设置',
        graph: graphTitle ?? '引文图',
        problem: '问题详情',
        action: '行动详情',
        'action-create': '记录行动',
        'action-edit': '编辑行动',
        'expression-compose': '写观点',
        profile: '主页',
        'graph-search': '搜索引文图'
    }

    const isWorkbenchFullHeightView = activeView === 'graph' || activeView === 'expression-compose' || activeView === 'action-create' || activeView === 'action-edit'
    const isListFullHeightView = activeView === 'my' || activeView === 'profile' || activeView === 'home' || activeView === 'following' || activeView === 'drafts' || activeView === 'mcp' || activeView === 'settings'

    return (
        // 两栏布局：桌面端左侧固定导航、右侧主内容区；移动端（≤768px）切换为单栏 + 吸顶精简栏 + 底部固定 Tab 导航。
        <div
            className={'relative isolate mx-auto grid w-[min(1360px,calc(100%-72px))] grid-cols-[224px_minmax(0,1040px)] gap-[52px] max-[1000px]:w-[min(960px,calc(100%-48px))] max-[1000px]:grid-cols-[190px_minmax(0,1fr)] max-[1000px]:gap-[36px] max-[768px]:block max-[768px]:w-full max-[768px]:px-4 ' + (isWorkbenchFullHeightView
                ? 'h-dvh min-h-[600px] overflow-y-clip max-[1000px]:h-auto max-[1000px]:min-h-screen max-[1000px]:overflow-visible'
                : isListFullHeightView
                    ? 'h-dvh min-h-[600px] overflow-y-clip max-[800px]:h-auto max-[800px]:min-h-screen max-[800px]:overflow-visible'
                    : 'min-h-screen')}>
            <AppBackdrop/>
            <MobileTopBar theme={theme} loading={loading} onToggleTheme={toggleTheme} onLogout={onLogout}/>
            {/* ── 左侧栏（桌面与平板）：品牌、全局导航、资料与账户操作 ── */}
            <aside className="sticky top-0 flex h-screen flex-col py-[30px] pb-6 max-[768px]:hidden">
                <a className="inline-flex w-max rounded-sm" href="#my" title="引序 我的"><Brand/></a>
                <nav className="mt-7 shrink-0 grid gap-1.5">
                    {globalNavigation.map(({view, label, icon: Icon}) => <a
                        className={'flex items-center justify-between gap-3 rounded-lg px-3 py-3 text-[15px] font-medium transition hover:bg-soft hover:text-ink ' + (globalView === view ? 'bg-soft font-semibold text-signal' : 'text-muted')}
                        href={'#' + view} key={view}>
                        <span className="inline-flex items-center gap-3"><Icon size={19} strokeWidth={1.8}/>{label}</span>
                        {view === 'following' && followingUnreadCount > 0 && (
                            <span
                                className="inline-flex min-w-5 items-center justify-center rounded-full bg-coral/12 px-1.5 py-0.5 text-[11px] font-semibold leading-none text-coral tabular-nums"
                                data-following-unread-badge
                            >
                                {followingUnreadCount > 99 ? '99+' : followingUnreadCount}
                            </span>
                        )}
                    </a>)}
                </nav>
                {/* 底部：传入上下文卡片时替换默认个人资料卡，超长时内部滚动不顶出操作栏。 */}
                <div className="mt-4 flex min-h-0 flex-1 flex-col justify-end gap-3">
                    {sidebarExtra ? (
                        <div className="min-h-0 overflow-y-auto overscroll-contain">
                            {sidebarExtra}
                        </div>
                    ) : (
                        !loading && profile && profileStats && <SidebarProfileCard profile={profile} stats={profileStats}/>
                    )}
                    <div className={'shrink-0 ' + (loading ? 'grid gap-[7px]' : 'grid grid-cols-2 gap-1.5')}>
                        <button
                            className="inline-flex min-h-[32px] items-center justify-center gap-1.5 rounded-md bg-transparent px-2 py-1.5 text-xs font-medium text-muted transition hover:bg-soft hover:text-signal"
                            type="button" onClick={toggleTheme}><span className="inline-flex">{theme === 'dark' ? <Sun size={14}/> :
                            <Moon size={14}/>}</span>{theme === 'dark' ? '浅色模式' : '深色模式'}</button>
                        {!loading && onLogout && <button
                            className="inline-flex min-h-[32px] items-center justify-center gap-1.5 rounded-md bg-transparent px-2 py-1.5 text-xs font-medium text-muted transition hover:bg-soft hover:text-coral"
                            type="button" onClick={onLogout}><span className="inline-flex"><LogOut size={14}/></span>退出登录</button>}
                    </div>
                </div>
            </aside>
            {/* ── 主内容区 ── */}
            <main className={'relative min-w-0 pt-[30px] max-[768px]:pt-3 ' + (isWorkbenchFullHeightView
                ? 'flex h-full min-h-0 flex-col overflow-y-clip pb-4 max-[1000px]:h-auto max-[1000px]:overflow-visible max-[768px]:pb-24'
                : isListFullHeightView
                    ? 'flex h-full min-h-0 flex-col overflow-y-clip pb-0 max-[800px]:h-auto max-[800px]:overflow-visible max-[800px]:pb-20 max-[768px]:pb-24'
                    : 'pb-20 max-[768px]:pb-24')} id="top">
                {activeView === 'graph' && backAction && <GraphBackButton action={backAction}/>}
                {activeView !== 'graph' && activeView !== 'action-create' && activeView !== 'action-edit' && activeView !== 'expression-compose' &&
                    <PageHeader title={activeView === 'drafts' && backAction ? '草稿详情' : pageTitle[activeView]} backAction={backAction}/>}
                {/* 当前业务页面由 App 决定；这里只负责把它放进主内容区。 */}
                {children}
            </main>
            <MobileBottomNav items={globalNavigation} activeView={globalView} followingUnreadCount={followingUnreadCount}/>
        </div>
    )
}
