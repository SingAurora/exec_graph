import { Footprints, Link2, MessageCircle } from 'lucide-react'
import { Tooltip } from '../../../shared/ui/tooltip/Tooltip'
import type { ProfileStats } from '../api/profiles'

type ProfileStatsRowProps = {
  stats: Omit<ProfileStats, 'citations'> & { citations?: number }
  className?: string
}

/** 资料卡地址下方展示的纯展示图标统计条：表达、行动与累计被引用次数。 */
export function ProfileStatsRow({ stats, className = '' }: ProfileStatsRowProps) {
  const citations = stats.citations ?? 0
  const items = [
    { key: 'expressions', tooltip: `${stats.expressions} 条表达`, count: stats.expressions, Icon: MessageCircle },
    { key: 'actions', tooltip: `${stats.actions} 条行动`, count: stats.actions, Icon: Footprints },
    { key: 'citations', tooltip: `${citations} 次被引用`, count: citations, Icon: Link2 },
  ]

  return (
    <div className={`flex flex-wrap items-center gap-x-3.5 gap-y-1 text-xs leading-5 text-muted ${className}`.trim()}>
      {items.map(({ key, tooltip, count, Icon }) => (
        <Tooltip key={key} content={tooltip}>
          <span
            className="inline-flex items-center gap-1 whitespace-nowrap tabular-nums"
            data-tooltip={tooltip}
          >
            <Icon size={12} strokeWidth={1.8} />
            {count}
          </span>
        </Tooltip>
      ))}
    </div>
  )
}
