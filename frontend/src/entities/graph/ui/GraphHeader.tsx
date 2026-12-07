import { Clock, Footprints, Link2, MessageCircle, UsersRound } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import type { Graph } from '../model/types'
import { defaultGraphBackground } from '../lib/appearance'
import { formatFullPublicationTime, formatPublicationTime } from '../../../shared/lib/date'
import { ImagePreviewTrigger } from '../../../shared/ui/ImagePreviewTrigger'
import { Tooltip } from '../../../shared/ui/tooltip/Tooltip'
import { GraphAvatar } from './GraphAvatar'

type GraphHeaderProps = {
  graph: Graph
  participantCount: number
  expressionCount: number
  citationCount: number
  actionCount: number
  lastActionAt?: string
  owner?: ReactNode
  actions?: ReactNode
}

/** 图文分离式行动图头部：上方干净的 5:1 横幅支持点击预览，下方纯纸色区域展示圆角方形头像、标题、4 项统计、轻量元信息与操作按钮。 */
export function GraphHeader({
  graph,
  participantCount,
  expressionCount,
  citationCount,
  actionCount,
  lastActionAt,
  owner,
  actions,
}: GraphHeaderProps) {
  const [failedCover, setFailedCover] = useState<string>()
  const coverUrl = graph.backgroundImage?.trim()
  const coverSource = coverUrl && coverUrl !== failedCover ? coverUrl : defaultGraphBackground
  const avatarUrl = graph.avatar?.trim()
  const avatarNode = <GraphAvatar graph={graph} size="header" />

  const hasMeta = Boolean(owner || lastActionAt)
  const statItems = [
    { icon: UsersRound, count: participantCount, label: `${participantCount} 人参与` },
    { icon: MessageCircle, count: expressionCount, label: `${expressionCount} 条表达` },
    { icon: Link2, count: citationCount, label: `${citationCount} 条引用` },
    { icon: Footprints, count: actionCount, label: `${actionCount} 条行动` },
  ]

  return (
    <header className="border-b border-line pb-4">
      <div className="relative aspect-[5/1] overflow-hidden rounded-lg bg-soft">
        {coverSource !== failedCover && (
          <img
            className="absolute inset-0 size-full object-cover dark:brightness-90"
            src={coverSource}
            alt=""
            onError={() => setFailedCover(coverSource)}
          />
        )}
        {coverSource !== failedCover && (
          <ImagePreviewTrigger
            image={{ url: coverSource, alt: `${graph.title}的背景图` }}
            className="absolute inset-0 size-full rounded-lg"
          />
        )}
      </div>
      <div className="relative -mt-9 flex flex-wrap items-end justify-between gap-x-4 gap-y-3 px-5">
        <span className="inline-flex shrink-0 rounded-[20px] border-4 border-paper bg-paper">
          {avatarUrl ? (
            <ImagePreviewTrigger image={{ url: avatarUrl, alt: `${graph.title}的头像` }} className="inline-flex rounded-[16px]">
              {avatarNode}
            </ImagePreviewTrigger>
          ) : avatarNode}
        </span>
        <div className="min-w-0 flex-1 pb-0.5 pt-10">
          <h2 className="break-words text-lg font-semibold leading-[1.35] tracking-[-.025em] text-ink">{graph.title}</h2>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm leading-5 text-muted">
            {statItems.map(({ icon: Icon, count, label }) => (
              <Tooltip key={label} content={label}>
                <span className="inline-flex items-center gap-1 whitespace-nowrap tabular-nums" data-tooltip={label}>
                  <Icon size={14} strokeWidth={1.8} />
                  {count}
                </span>
              </Tooltip>
            ))}
            {hasMeta && (
              <>
                <span className="h-3 w-px bg-line" />
                {owner && (
                  <span className="inline-flex items-center gap-1 whitespace-nowrap text-xs text-muted">
                    图主 {owner}
                  </span>
                )}
                {lastActionAt && (
                  <span className="inline-flex items-center gap-1 whitespace-nowrap text-xs text-muted">
                    <Clock size={12} strokeWidth={1.8} />
                    <time dateTime={lastActionAt} title={`最近活跃：${formatFullPublicationTime(lastActionAt)}`}>
                      最近活跃 {formatPublicationTime(lastActionAt)}
                    </time>
                  </span>
                )}
              </>
            )}
          </div>
        </div>
        {actions && <div className="ml-auto flex shrink-0 items-center pb-0.5">{actions}</div>}
      </div>
    </header>
  )
}
