import { Footprints, Link2, MessageCircle } from 'lucide-react'
import { Tooltip } from '../../../shared/ui/tooltip/Tooltip'
import type { ProfileStats } from '../api/profiles'

type ProfileStatsRowProps = {
  stats: Omit<ProfileStats, 'citations'> & { citations?: number }
  profileHref: string
  onNavigate?: () => void
  className?: string
}

/** 资料卡地址下方展示的紧凑图标统计条：表达、行动与累计被引用次数。 */
export function ProfileStatsRow({ stats, profileHref, onNavigate, className = '' }: ProfileStatsRowProps) {
  const citations = stats.citations ?? 0
  const linkItems = [
    { tab: 'expressions', label: '表达', count: stats.expressions, Icon: MessageCircle },
    { tab: 'actions', label: '行动', count: stats.actions, Icon: Footprints },
  ]

  return (
    <nav className={`flex flex-wrap items-center gap-x-3.5 gap-y-1 text-xs leading-5 text-muted ${className}`.trim()}>
      {linkItems.map(({ tab, label, count, Icon }) => (
        <Tooltip key={tab} content={`${count} 条${label}`}>
          <a
            className="inline-flex items-center gap-1 whitespace-nowrap rounded-sm tabular-nums transition-colors hover:text-signal focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal"
            href={profileHref + '&tab=' + tab}
            onClick={() => onNavigate?.()}
            data-tooltip={`${count} 条${label}`}
          >
            <Icon size={12} strokeWidth={1.8} />
            {count}
          </a>
        </Tooltip>
      ))}
      <Tooltip content={`${citations} 次被引用`}>
        <span
          className="inline-flex items-center gap-1 whitespace-nowrap tabular-nums"
          data-tooltip={`${citations} 次被引用`}
        >
          <Link2 size={12} strokeWidth={1.8} />
          {citations}
        </span>
      </Tooltip>
    </nav>
  )
}
