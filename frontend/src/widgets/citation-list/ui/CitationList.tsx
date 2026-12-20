import { useMemo, type ReactNode } from 'react'
import { Lightbulb, Link2 } from 'lucide-react'
import { useInfiniteList } from '../../../shared/lib/useInfiniteList'
import type { ActionReference } from '../../../entities/expression/lib/references'
import { getActionExpression } from '../../../entities/expression/lib/expressions'
import type { UserProfile } from '../../../entities/profile/model/types'
import { formatFullPublicationTime, formatPublicationTime } from '../../../shared/lib/date'
import { getMarkdownSummary } from '../../../shared/lib/markdownSummary'
import { getNodeCode } from '../../../entities/expression/lib/node-code'
import { Avatar } from '../../../shared/ui/Avatar'
import { ProfilePreview } from '../../../entities/profile/ui/ProfilePreview'
import { EmptyState, ListEmptyState } from '../../../shared/ui/empty-state/EmptyState'
import { ListEnd } from '../../../shared/ui/ListEnd'

type Props = {
  references: ActionReference[]
  users: UserProfile[]
  active: boolean
  infinite?: boolean
  searchQuery?: string
  filtered?: boolean
  showEnd?: boolean
  showNodeCodes?: boolean
  showTypeBadge?: boolean
  dividers?: boolean
  unreadTargetUuids?: Set<string>
  highlightCitedUserUuid?: string
  onExplore: (reference: ActionReference) => void
  onOpenSource?: (reference: ActionReference) => void
  renderContext?: (reference: ActionReference) => ReactNode
  renderTrailing?: (reference: ActionReference) => ReactNode
}

const stanceLabels = { adopt: '认可', doubt: '质疑', reject: '反对' } as const
const stanceBadgeClass = {
  adopt: 'border-adopt/30 text-adopt',
  doubt: 'border-warning/30 text-warning',
  reject: 'border-coral/30 text-coral',
} as const

/** 引用栏目展示行为记录：首行突出“谁以何态度引用了谁的观点”，下方明确标注理由，并成对列出引用方与被引用观点。 */
export function CitationList({ references, users, active, infinite = true, searchQuery, filtered = false, showEnd, showNodeCodes = false, showTypeBadge = false, dividers = true, unreadTargetUuids, highlightCitedUserUuid, onExplore, onOpenSource, renderContext, renderTrailing }: Props) {
  const citations = useMemo(() => references.filter((reference) => reference.isCitation), [references])
  const usersById = useMemo(() => new Map(users.map((user) => [user.uuid, user])), [users])
  const { visibleCount, endRef, hasMore } = useInfiniteList({ itemCount: citations.length, infinite, active })

  if (!citations.length) {
    const hasQuery = Boolean(searchQuery?.trim())
    return (
      hasQuery || filtered
        ? <EmptyState compact title="没有找到匹配的引用" description={hasQuery ? '换个关键词试试' : '试试切换其他筛选条件'} />
        : <ListEmptyState />
    )
  }

  return (
    <div className="min-w-0">
      <section className={dividers ? 'divide-y divide-line/60' : undefined}>
        {(infinite ? citations.slice(0, visibleCount) : citations).map((reference) => {
          const sourceAuthor = usersById.get(reference.source.authorUuid) ?? reference.source.author
          const targetAuthor = usersById.get(reference.target.authorUuid) ?? reference.target.author
          const sourceAuthorName = sourceAuthor?.name ?? reference.source.authorUuid
          const targetAuthorName = targetAuthor?.name ?? reference.target.authorUuid
          const sourceTitle = reference.source.expressionTitle?.trim() || ''
          const rawSnapshot = reference.snapshot?.trim()
            ? reference.snapshot
            : (reference.source.expressionMarkdown ?? getActionExpression([reference.source], reference.source.uuid).markdown)
          const summary = getMarkdownSummary(rawSnapshot)
          const opinion = reference.opinion?.trim() || ''
          const sourceText = sourceTitle || summary
          const targetTitle = reference.target.expressionTitle?.trim() || ''
          const targetFallback = getMarkdownSummary(reference.target.expressionMarkdown ?? reference.target.markdown)
          const targetText = targetTitle || targetFallback
          const citedCurrentUser = Boolean(
            highlightCitedUserUuid
            && reference.source.authorUuid === highlightCitedUserUuid
            && reference.target.authorUuid !== highlightCitedUserUuid,
          )
          const unreadCitation = Boolean(
            unreadTargetUuids?.has(`${reference.target.uuid}:${reference.source.uuid}`)
            || unreadTargetUuids?.has(reference.target.uuid),
          )
          return (
            <article className={`group relative isolate min-w-0 ${dividers ? 'py-4' : 'px-1 py-3.5'}`} key={reference.uuid} data-reference-id={reference.uuid}>
              <button
                className={`absolute z-0 w-full cursor-pointer rounded-lg border-0 bg-transparent p-0 text-left focus-visible:outline-2 focus-visible:outline-signal ${dividers ? 'inset-x-0 inset-y-1 focus-visible:-outline-offset-2' : 'inset-0 focus-visible:outline-offset-2'}`}
                type="button"
                title="查看引用方观点"
                onClick={() => onExplore(reference)}
              />
              <div className="pointer-events-none relative">
                <div className="flex items-start gap-2.5">
                  <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-1.5 gap-y-1 text-sm leading-6">
                    {unreadCitation && <span className="size-1.5 shrink-0 rounded-full bg-coral" title="未读通知" />}
                    <ProfileLink id={reference.target.authorUuid} profile={targetAuthor} />
                    {reference.stance && <span className={`rounded-full border px-2 py-0.5 text-[11px] font-medium leading-4 ${stanceBadgeClass[reference.stance]}`}>{stanceLabels[reference.stance]}</span>}
                    <span className="shrink-0 text-muted">了</span>
                    <ProfilePreview profile={sourceAuthor} userUuid={reference.source.authorUuid} className="pointer-events-auto relative z-10 inline-flex max-w-full items-center rounded-sm text-copy hover:text-signal focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal">
                      <span className="truncate font-medium">{sourceAuthorName}</span>
                    </ProfilePreview>
                    <span className="shrink-0 text-muted">的观点</span>
                    {citedCurrentUser && (
                      <span
                        className="rounded-full border border-signal/30 bg-signal-soft px-2 py-0.5 text-[11px] font-medium leading-4 text-signal"
                        data-cited-me-badge
                      >
                        引用了你
                      </span>
                    )}
                  </div>
                  {renderTrailing && <div className="pointer-events-auto relative z-10 ml-auto shrink-0">{renderTrailing(reference)}</div>}
                </div>
                {opinion && (
                  <div className="mt-2 flex items-start gap-2">
                    <span className="mt-0.5 inline-flex shrink-0 items-center rounded border border-line/80 bg-soft/80 px-1.5 py-0.5 text-[11px] font-medium leading-4 text-muted">
                      理由
                    </span>
                    <p className="min-w-0 flex-1 line-clamp-2 whitespace-pre-wrap text-sm leading-[1.75] text-copy transition-colors group-hover:text-ink">
                      {opinion}
                    </p>
                  </div>
                )}
                {(targetText || sourceText) && (
                  <div className="mt-2.5 space-y-1.5 text-[13px] leading-5">
                    {targetText && (
                      <div className="flex min-w-0 items-center gap-1.5">
                        <Lightbulb size={13} className="shrink-0 text-signal" />
                        <span className="shrink-0 text-xs text-muted">引用方 · {targetAuthorName}：</span>
                        <button
                          type="button"
                          onClick={() => onExplore(reference)}
                          title={`查看引用方观点：${targetTitle || targetText}`}
                          className={`pointer-events-auto relative z-10 min-w-0 cursor-pointer truncate rounded-sm border-0 bg-transparent p-0 text-left transition-colors hover:text-signal focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal ${targetTitle ? 'font-medium text-ink' : 'text-copy'}`}
                        >
                          {targetText}
                        </button>
                      </div>
                    )}
                    {sourceText && (
                      <div className="flex min-w-0 items-center gap-1.5">
                        <Link2 size={13} className="shrink-0 text-muted" />
                        <span className="shrink-0 text-xs text-muted">被引用 · {sourceAuthorName}：</span>
                        {onOpenSource ? (
                          <button
                            type="button"
                            onClick={() => onOpenSource(reference)}
                            title={`查看被引用观点：${sourceTitle || sourceText}`}
                            className={`pointer-events-auto relative z-10 min-w-0 cursor-pointer truncate rounded-sm border-0 bg-transparent p-0 text-left transition-colors hover:text-signal focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal ${sourceTitle ? 'font-medium text-ink' : 'text-copy'}`}
                          >
                            {sourceText}
                          </button>
                        ) : (
                          <span className={`min-w-0 truncate transition-colors group-hover:text-signal ${sourceTitle ? 'font-medium text-ink' : 'text-copy'}`}>
                            {sourceText}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                )}
                <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs leading-5 text-muted">
                  {renderContext && <div className="pointer-events-auto relative z-10 inline-flex min-w-0 max-w-full items-center leading-5">{renderContext(reference)}</div>}
                  <time className="pointer-events-auto relative z-10 cursor-text" dateTime={reference.target.createdAt} title={formatFullPublicationTime(reference.target.createdAt)}>{formatPublicationTime(reference.target.createdAt)}</time>
                  {showNodeCodes && <span className="pointer-events-auto relative z-10 cursor-text">{getNodeCode(reference.source)} → {getNodeCode(reference.target)}</span>}
                  {showTypeBadge && <span className="pointer-events-auto relative z-10 ml-auto inline-flex items-center gap-1" title="这是观点之间的引用"><Link2 size={13} />引用</span>}
                </div>
              </div>
            </article>
          )
        })}
      </section>
      {(showEnd ?? infinite) && <ListEnd ref={endRef} hasMore={infinite && hasMore} className={dividers ? 'py-7' : 'py-8'} />}
    </div>
  )
}

function ProfileLink({ id, profile }: { id: string; profile?: UserProfile }) {
  const name = profile?.name ?? id
  return (
    <ProfilePreview profile={profile} userUuid={id} className="pointer-events-auto relative z-10 inline-flex max-w-full items-center gap-2 rounded-sm text-ink hover:text-signal focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal">
      <Avatar profile={profile} label={name} size="compact" /><strong className="truncate text-sm font-medium">{name}</strong>
    </ProfilePreview>
  )
}
