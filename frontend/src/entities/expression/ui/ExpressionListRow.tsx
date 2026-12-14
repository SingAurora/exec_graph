import type { ReactNode } from 'react'
import { Footprints, Link2, Target } from 'lucide-react'
import type { ExpressionView } from '../model/types'
import { GraphContextLink } from '../../graph/ui/GraphContextLink'
import { ProfilePreview } from '../../profile/ui/ProfilePreview'
import { Avatar } from '../../../shared/ui/Avatar'
import { HighlightedText } from '../../../shared/ui/HighlightedText'
import { Tooltip } from '../../../shared/ui/tooltip/Tooltip'
import { formatFullPublicationTime, formatPublicationTime } from '../../../shared/lib/date'
import { getMarkdownSummary } from '../../../shared/lib/markdownSummary'
import { getSearchExcerpt } from '../../../shared/lib/search'

type Props = {
  expression: ExpressionView
  searchQuery?: string
  showGraphLink?: boolean
  showMetrics?: boolean
  unread?: boolean
  trailing?: ReactNode
  onOpen: (expression: ExpressionView) => void
  onOpenGraph?: (graphUuid: string) => void
  onSelectTag?: (tag: string) => void
}

/** 论文式表达列表条目：默认聚焦最终生成的观点标题与正文摘要，行动依据、引用计数与本人私有标签以轻指标展示。 */
export function ExpressionListRow({
  expression,
  searchQuery,
  showGraphLink = true,
  showMetrics = true,
  unread = false,
  trailing,
  onOpen,
  onOpenGraph,
  onSelectTag,
}: Props) {
  const authorName = expression.author?.name || expression.authorUuid
  const summary = getMarkdownSummary(expression.markdown)
  const excerpt = searchQuery ? getSearchExcerpt(summary, searchQuery) : summary
  const profileHint = expression.author ? {
    uuid: expression.author.uuid,
    name: expression.author.name,
    email: '',
    gender: 'unknown' as const,
    bio: '',
    avatar: expression.author.avatar,
    activeDays: 0,
  } : undefined

  return (
    <article className="group relative isolate min-w-0 py-5" data-expression-id={expression.uuid}>
      <button
        type="button"
        title="阅读观点全文"
        onClick={() => onOpen(expression)}
        className="absolute inset-x-0 inset-y-1 z-0 w-full cursor-pointer rounded-lg border-0 bg-transparent p-0 text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-signal"
      />
      <div className="pointer-events-none relative">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-xs leading-5 text-muted">
          {unread && <span className="pointer-events-none size-1.5 shrink-0 rounded-full bg-coral" title="未读通知" />}
          <ProfilePreview
            profile={profileHint}
            userUuid={expression.authorUuid}
            className="pointer-events-auto relative z-10 inline-flex items-center gap-2 rounded-sm text-ink hover:text-signal focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal"
          >
            <Avatar profile={profileHint} label={authorName.slice(0, 1)} size="compact" />
            <strong className="text-sm font-medium">{authorName}</strong>
          </ProfilePreview>
          <time className="pointer-events-auto relative z-10 cursor-text" dateTime={expression.createdAt} title={formatFullPublicationTime(expression.createdAt)}>
            {formatPublicationTime(expression.createdAt)}
          </time>
          {trailing && <div className="pointer-events-auto relative z-10 ml-auto shrink-0">{trailing}</div>}
        </div>

        {expression.title && (
          <h3 className="mt-2 truncate text-base font-semibold leading-[1.6] tracking-[-.02em] text-ink transition-colors group-hover:text-signal" title={expression.title}>
            <HighlightedText text={expression.title} query={searchQuery} />
          </h3>
        )}

        <p className={`${expression.title ? 'mt-1.5' : 'mt-2.5'} line-clamp-3 text-sm leading-[1.85] text-copy transition-colors group-hover:text-ink`}>
          <HighlightedText text={excerpt} query={searchQuery} />
        </p>

        {expression.myTags && expression.myTags.length > 0 && (
          <div className="mt-2 flex flex-wrap items-center gap-1.5" data-expression-my-tags>
            {expression.myTags.map((tag) => (
              onSelectTag ? (
                <button
                  key={tag}
                  type="button"
                  data-expression-my-tag={tag}
                  title={`按私有标签 #${tag} 筛选`}
                  onClick={(event) => {
                    event.stopPropagation()
                    onSelectTag(tag)
                  }}
                  className="pointer-events-auto relative z-10 inline-flex cursor-pointer items-center rounded-full border border-signal/25 bg-signal-soft/55 px-2 py-0.5 text-[11px] font-medium leading-4 text-signal transition hover:border-signal/50 hover:bg-signal-soft"
                >
                  #{tag}
                </button>
              ) : (
                <span
                  key={tag}
                  data-expression-my-tag={tag}
                  className="inline-flex items-center rounded-full border border-signal/25 bg-signal-soft/55 px-2 py-0.5 text-[11px] font-medium leading-4 text-signal"
                >
                  #{tag}
                </span>
              )
            ))}
          </div>
        )}

        {showGraphLink && onOpenGraph && expression.problem && (
          <div className="mt-2.5 flex items-center text-xs leading-5 text-muted">
            <div className="pointer-events-auto relative z-10 inline-flex min-w-0 max-w-full items-center leading-5">
              <GraphContextLink id={expression.graphUuid} title={expression.graphTitle} onOpen={onOpenGraph} />
            </div>
          </div>
        )}

        {(expression.problem || (showGraphLink && onOpenGraph) || showMetrics) && (
          <div className={`${showGraphLink && onOpenGraph && expression.problem ? 'mt-1.5' : 'mt-2.5'} flex flex-wrap items-center gap-x-3 gap-y-1 text-xs leading-5 text-muted`}>
            {expression.problem ? (
              <a
                href={`#graph?${new URLSearchParams({ graphUuid: expression.graphUuid, problemUuid: expression.problem.uuid }).toString()}`}
                className="pointer-events-auto relative z-10 inline-flex min-w-0 max-w-full items-center gap-1.5 rounded-sm text-muted transition-colors hover:text-signal focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal"
                title={`查看问题：${expression.problem.title}`}
              >
                <Target size={12} className="shrink-0" />
                <span className="truncate">{expression.problem.title}</span>
              </a>
            ) : (
              showGraphLink && onOpenGraph && (
                <div className="pointer-events-auto relative z-10 inline-flex min-w-0 max-w-full items-center leading-5">
                  <GraphContextLink id={expression.graphUuid} title={expression.graphTitle} onOpen={onOpenGraph} />
                </div>
              )
            )}
            {showMetrics && (
              <span className="pointer-events-auto relative z-10 ml-auto inline-flex items-center gap-3 leading-5">
                <Tooltip content={`${expression.citationCount} 次被引用`}>
                  <span className="inline-flex items-center gap-1 whitespace-nowrap tabular-nums" data-tooltip={`${expression.citationCount} 次被引用`}>
                    <Link2 size={12} />
                    {expression.citationCount}
                  </span>
                </Tooltip>
                <Tooltip content={`基于 ${expression.evidenceCount} 条个人行动依据`}>
                  <span className="inline-flex items-center gap-1 whitespace-nowrap tabular-nums" data-tooltip={`${expression.evidenceCount} 条行动依据`}>
                    <Footprints size={12} />
                    {expression.evidenceCount}
                  </span>
                </Tooltip>
              </span>
            )}
          </div>
        )}
      </div>
    </article>
  )
}
