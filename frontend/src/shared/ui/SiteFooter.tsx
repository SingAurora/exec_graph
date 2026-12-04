import { Shield } from 'lucide-react'

const ICP_FILING = {
  label: '闽ICP备2026045101号',
  href: 'https://beian.miit.gov.cn/',
  title: '工业和信息化部备案管理系统',
}

// 示例占位：获得正式公安备案后替换此处的 code、label（以及左侧图标）。
const PUBLIC_SECURITY_CODE = '35020602000000'
const PUBLIC_SECURITY_FILING = {
  label: `闽公网安备 ${PUBLIC_SECURITY_CODE}号`,
  href: `https://beian.mps.gov.cn/#/query/webSearch?code=${PUBLIC_SECURITY_CODE}`,
  title: '全国互联网安全管理服务平台（公安备案示例占位）',
}

/** 站点备案信息；同时展示 ICP 备案与公安备案入口，窄侧栏自动折行。 */
export function SiteFooter({ className = '' }: { className?: string }) {
  const linkClass = 'inline-flex items-center gap-1 whitespace-nowrap rounded-sm transition-colors hover:text-signal focus-visible:outline-2 focus-visible:outline-signal'

  return (
    <footer className={`flex flex-wrap items-center justify-center gap-x-3 gap-y-0.5 text-center text-[11px] leading-[18px] text-muted ${className}`.trim()}>
      <a
        className={linkClass}
        href={ICP_FILING.href}
        target="_blank"
        rel="noreferrer"
        title={ICP_FILING.title}
      >
        {ICP_FILING.label}
      </a>
      <a
        className={linkClass}
        href={PUBLIC_SECURITY_FILING.href}
        target="_blank"
        rel="noreferrer"
        title={PUBLIC_SECURITY_FILING.title}
      >
        <Shield size={12} strokeWidth={1.8} />
        {PUBLIC_SECURITY_FILING.label}
      </a>
    </footer>
  )
}
