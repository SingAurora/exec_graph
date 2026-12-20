import { Footprints, Lightbulb, Link2 } from 'lucide-react'
import { Tooltip } from '../../../shared/ui/tooltip/Tooltip'
import type { ProfileStats } from '../api/profiles'

type ProfileStatsRowProps = {
  stats: Omit<ProfileStats, 'citations'> & { citations?: number }
  size?: 'compact' | 'regular'
  className?: string
}

/** 个人资料卡与主页地址下方展示的纯展示图标统计条：观点、行动与累计被引用次数（悬浮展示立场分布）。 */
export function ProfileStatsRow({ stats, size = 'compact', className = '' }: ProfileStatsRowProps) {
  const citations = stats.citations ?? 0
  const hasStanceBreakdown = citations > 0 && (
    stats.adoptCitations !== undefined
    || stats.doubtCitations !== undefined
    || stats.rejectCitations !== undefined
  )
  const citationTooltip = hasStanceBreakdown
    ? `${citations} 次被引用（认可 ${stats.adoptCitations ?? 0} · 质疑 ${stats.doubtCitations ?? 0} · 反对 ${stats.rejectCitations ?? 0}）`
    : `${citations} 次被引用`
  const iconSize = size === 'regular' ? 14 : 12
  const sizeClass = size === 'regular' ? 'gap-x-4 text-sm leading-5' : 'gap-x-3.5 text-xs leading-5'
  const items = [
    { key: 'expressions', tooltip: `${stats.expressions} 条观点`, count: stats.expressions, Icon: Lightbulb },
    { key: 'actions', tooltip: `${stats.actions} 条行动`, count: stats.actions, Icon: Footprints },
    { key: 'citations', tooltip: citationTooltip, count: citations, Icon: Link2 },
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
