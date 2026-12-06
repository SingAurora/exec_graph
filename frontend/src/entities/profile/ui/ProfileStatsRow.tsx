import { Footprints, Link2, MessageCircle } from 'lucide-react'
import { Tooltip } from '../../../shared/ui/tooltip/Tooltip'
import type { ProfileStats } from '../api/profiles'

type ProfileStatsRowProps = {
  stats: Omit<ProfileStats, 'citations'> & { citations?: number }
  size?: 'compact' | 'regular'
  className?: string
}

/** 个人资料卡与主页地址下方展示的纯展示图标统计条：表达、行动与累计被引用次数。 */
export function ProfileStatsRow({ stats, size = 'compact', className = '' }: ProfileStatsRowProps) {
  const citations = stats.citations ?? 0
  const iconSize = size === 'regular' ? 14 : 12
  const sizeClass = size === 'regular' ? 'gap-x-4 text-sm leading-5' : 'gap-x-3.5 text-xs leading-5'
  const items = [
    { key: 'expressions', tooltip: `${stats.expressions} 条表达`, count: stats.expressions, Icon: MessageCircle },
    { key: 'actions', tooltip: `${stats.actions} 条行动`, count: stats.actions, Icon: Footprints },
    { key: 'citations', tooltip: `${citations} 次被引用`, count: citations, Icon: Link2 },
  ]

  return (
    <div className={`flex flex-wrap items-center gap-y-1 text-muted ${sizeClass} ${className}`.trim()}>
      {items.map(({ key, tooltip, count, Icon }) => (
        <Tooltip key={key} content={tooltip}>
          <span
            className="inline-flex items-center gap-1 whitespace-nowrap tabular-nums"
            data-tooltip={tooltip}
          >
            <Icon size={iconSize} strokeWidth={1.8} />
            {count}
          </span>
        </Tooltip>
      ))}
    </div>
  )
}
