import { useEffect, useMemo, useRef, type ReactNode } from 'react'
import { Footprints, Link2, Target, UserRound } from 'lucide-react'
import { observeListEnd, useInfiniteList } from '../../../shared/lib/useInfiniteList'
import { getActionExpression, getActionExpressionOrigin } from '../../../entities/action/lib/expressions'
import { getActionContextIds } from '../../../entities/action/lib/graph'
import type { ActionDocumentMode, ActionNode } from '../../../entities/action/model/types'
import { ExpressionSource } from '../../../entities/action/ui/ExpressionContent'
import type { UserProfile } from '../../../entities/profile/model/types'
import { formatFullPublicationTime, formatPublicationTime } from '../../../shared/lib/date'
import { getMarkdownSummary } from '../../../shared/lib/markdownSummary'
import { getSearchExcerpt } from '../../../shared/lib/search'
import { HighlightedText } from '../../../shared/ui/HighlightedText'
import { Avatar } from '../../../shared/ui/Avatar'
import { ProfilePreview } from '../../../entities/profile/ui/ProfilePreview'
import { RecordThumbnails } from '../../../shared/ui/RecordThumbnails'
import { EmptyState, ListEmptyState } from '../../../shared/ui/empty-state/EmptyState'
import { ListEnd } from '../../../shared/ui/ListEnd'
import { Tooltip } from '../../../shared/ui/tooltip/Tooltip'

type ExpressionPostListProps = {
  nodes: ActionNode[]
  actions: ActionNode[]
  users: UserProfile[]
  mode: ActionDocumentMode
  searchQuery?: string
  infinite?: boolean
  active?: boolean
  showEnd?: boolean
  hasMore?: boolean
  loadingMore?: boolean
  onLoadMore?: () => void
  unreadNodeUuids?: Set<string>
  summaryLines?: 2 | 3
  dividers?: boolean
  showMetrics?: boolean
  onExplore: (node: ActionNode, mode: ActionDocumentMode) => void
  renderPrimary?: (node: ActionNode) => ReactNode
  renderContext?: (node: ActionNode) => ReactNode
  renderTrailing?: (node: ActionNode) => ReactNode
}

/** 表达／行动共用内容条目；文档、用户资料和图片各有独立入口，不互相触发跳转。 */
export function ExpressionPostList({ nodes, actions, users, mode, searchQuery, infinite = false, active = true, showEnd, hasMore: remoteHasMore, loadingMore = false, onLoadMore, unreadNodeUuids, summaryLines, dividers = true, showMetrics = true, onExplore, renderPrimary, renderContext, renderTrailing }: ExpressionPostListProps) {
  const effectiveSummaryLines = summaryLines ?? (mode === 'expression' ? 3 : 2)
  const contextCounts = useMemo(() => mode === 'expression' && showMetrics
    ? new Map(nodes.map((node) => [node.uuid, getActionContextIds(actions.filter((action) => action.graphUuid === node.graphUuid), node.uuid).size]))
    : new Map<string, number>(), [actions, nodes, mode, showMetrics])
  const localCitationCounts = useMemo(() => {
    const counts = new Map<string, number>()
    if (mode !== 'expression' || !showMetrics) return counts
    for (const action of actions) {
      for (const citation of action.citations ?? []) counts.set(citation.sourceUuid, (counts.get(citation.sourceUuid) ?? 0) + 1)
    }
    return counts
  }, [actions, mode, showMetrics])
  const local = useInfiniteList({ itemCount: nodes.length, infinite: infinite && !onLoadMore, active })
  const remoteEndRef = useRef<HTMLParagraphElement>(null)
  useEffect(() => observeListEnd(remoteEndRef.current, active && Boolean(onLoadMore) && Boolean(remoteHasMore) && !loadingMore, () => {
    onLoadMore?.()
  }), [active, loadingMore, onLoadMore, remoteHasMore])
  const endRef = onLoadMore ? remoteEndRef : local.endRef
  const effectiveHasMore = onLoadMore ? Boolean(remoteHasMore) : (infinite && local.hasMore)

  if (!nodes.length) return searchQuery?.trim()
    ? <EmptyState compact title={mode === 'expression' ? '没有找到匹配的观点' : '没有找到匹配的行动'} description="换个关键词试试" />
    : <ListEmptyState />
  return (
    <div className="min-w-0">
      <section className={dividers ? 'divide-y divide-line/60' : undefined}>
        {(infinite && !onLoadMore ? nodes.slice(0, local.visibleCount) : nodes).map((node) => <ActionPostItem key={node.uuid} node={node} contextCount={contextCounts.get(node.uuid)} citationCount={mode === 'expression' && showMetrics ? (node.citationCount ?? localCitationCounts.get(node.uuid) ?? 0) : undefined} unread={unreadNodeUuids?.has(node.uuid)} actions={actions} users={users} mode={mode} searchQuery={searchQuery} summaryLines={effectiveSummaryLines} dividers={dividers} showMetrics={showMetrics} onExplore={onExplore} renderPrimary={renderPrimary} renderContext={renderContext} renderTrailing={renderTrailing} />)}
      </section>
      {(showEnd ?? (infinite || Boolean(onLoadMore))) && <ListEnd ref={endRef} hasMore={effectiveHasMore} className={dividers ? 'py-7' : 'py-8'} />}
    </div>
  )
}

function ActionPostItem({ node, contextCount, citationCount, unread, actions, users, mode, searchQuery, summaryLines = 2, dividers = true, showMetrics = true, onExplore, renderPrimary, renderContext, renderTrailing }: Omit<ExpressionPostListProps, 'nodes' | 'infinite' | 'active'> & { node: ActionNode; contextCount?: number; citationCount?: number; unread?: boolean }) {
  const author = users.find((user) => user.uuid === node.authorUuid)
  const expression = mode === 'expression' ? getActionExpression(actions, node.uuid) : undefined
  const sourceAuthorUuid = expression?.sourceNode?.expressionSupplement?.authorUuid ?? expression?.sourceNode?.authorUuid
  const sourceAuthor = users.find((user) => user.uuid === sourceAuthorUuid)
  const expressionTitle = expression?.sourceNode?.expressionTitle || node.expressionTitle
  const previewImages = expression ? (expression.markdown.trim() ? expression.sourceNode?.images ?? [] : []) : node.images
  const markdown = expression?.markdown ?? node.objectiveMarkdown ?? node.markdown
  const summary = getMarkdownSummary(markdown)
  const excerpt = searchQuery ? getSearchExcerpt(summary, searchQuery) : summary
  const problemTag = mode === 'expression' ? node.problem : undefined
  const openDocument = () => onExplore(node, mode)
  const documentLabel = mode === 'expression' ? '观点' : '行动'
  return (
    <article className={`group relative isolate min-w-0 ${dividers ? 'py-5' : 'px-1 py-4'}`} data-node-id={node.uuid}>
      <button className={`absolute z-0 w-full cursor-pointer rounded-lg border-0 bg-transparent p-0 text-left focus-visible:outline-2 focus-visible:outline-signal ${dividers ? 'inset-x-0 inset-y-1 focus-visible:-outline-offset-2' : 'inset-0 focus-visible:outline-offset-2'}`} type="button" title={`阅读全文：${documentLabel}`} onClick={openDocument} />
      <div className="pointer-events-none relative">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-xs leading-5 text-muted">
          {unread && <span className="pointer-events-none size-1.5 shrink-0 rounded-full bg-coral" title="未读通知"/>}
          {renderPrimary ? (
            <div className="pointer-events-auto relative z-10 inline-flex min-w-0 max-w-full items-center">{renderPrimary(node)}</div>
          ) : <>
            <ProfilePreview profile={author} userUuid={node.authorUuid} className="pointer-events-auto relative z-10 inline-flex items-center gap-2 rounded-sm text-ink hover:text-signal focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal">
              <Avatar profile={author} label={(author?.name ?? node.authorUuid).slice(0, 1)} size="compact" /><strong className="text-sm font-medium">{author?.name ?? node.authorUuid}</strong>
            </ProfilePreview>
            <time className="pointer-events-auto relative z-10 cursor-text" dateTime={node.createdAt} title={formatFullPublicationTime(node.createdAt)}>{formatPublicationTime(node.createdAt)}</time>
          </>}
          {renderTrailing && <div className="pointer-events-auto relative z-10 ml-auto shrink-0">{renderTrailing(node)}</div>}
        </div>
        {mode === 'expression' && expressionTitle && <h3 className="mt-2 truncate text-base font-semibold leading-[1.6] tracking-[-.02em] transition-colors group-hover:text-signal" title={expressionTitle}><HighlightedText text={expressionTitle} query={searchQuery} /></h3>}
        <div className={`${mode === 'expression' && expressionTitle ? 'mt-2' : 'mt-3'}`}>
          {expression && <ExpressionSource origin={getActionExpressionOrigin(actions, node.uuid)} />}
          <p className={`${summaryLines === 3 ? 'line-clamp-3' : 'line-clamp-2'} text-sm leading-[1.85] transition-colors ${summary ? (mode === 'expression' && expressionTitle ? 'text-copy group-hover:text-ink' : 'text-copy group-hover:text-signal') : 'text-muted'}`}><HighlightedText text={excerpt || `暂无${documentLabel}`} query={searchQuery} /></p>
          <RecordThumbnails images={previewImages} />
        </div>
        {!renderPrimary && renderContext && problemTag && (
          <div className="mt-2.5 flex items-center text-xs leading-5 text-muted">
            <div className="pointer-events-auto relative z-10 inline-flex min-w-0 max-w-full items-center leading-5">{renderContext(node)}</div>
          </div>
        )}
        <div className={`${!renderPrimary && renderContext && problemTag ? 'mt-1.5' : 'mt-2'} flex flex-wrap items-center gap-x-3 gap-y-1 text-xs leading-5 text-muted`}>
          {expression && sourceAuthorUuid && sourceAuthorUuid !== node.authorUuid && <span className="inline-flex items-center leading-5">沿用{sourceAuthor?.name ?? sourceAuthorUuid}的观点</span>}
          {renderPrimary ? <>
            <ProfilePreview profile={author} userUuid={node.authorUuid} className="pointer-events-auto relative z-10 inline-flex min-w-0 max-w-full items-center gap-1.5 rounded-sm text-xs leading-5 text-muted hover:text-signal focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal">
              <UserRound size={12} className="shrink-0" /><span className="truncate leading-5">{author?.name ?? node.authorUuid}</span>
            </ProfilePreview>
            <time className="pointer-events-auto relative z-10 cursor-text" dateTime={node.createdAt} title={formatFullPublicationTime(node.createdAt)}>{formatPublicationTime(node.createdAt)}</time>
            {problemTag && (
              <a
                href={`#graph?${new URLSearchParams({ graphUuid: node.graphUuid, problemUuid: problemTag.uuid }).toString()}`}
                className="pointer-events-auto relative z-10 inline-flex min-w-0 max-w-full items-center gap-1.5 rounded-sm text-muted transition-colors hover:text-signal focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal"
                title={`查看问题：${problemTag.title}`}
              >
                <Target size={12} className="shrink-0" />
                <span className="truncate">{problemTag.title}</span>
              </a>
            )}
          </> : problemTag ? (
            <a
              href={`#graph?${new URLSearchParams({ graphUuid: node.graphUuid, problemUuid: problemTag.uuid }).toString()}`}
              className="pointer-events-auto relative z-10 inline-flex min-w-0 max-w-full items-center gap-1.5 rounded-sm text-muted transition-colors hover:text-signal focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal"
              title={`查看问题：${problemTag.title}`}
            >
              <Target size={12} className="shrink-0" />
              <span className="truncate">{problemTag.title}</span>
            </a>
          ) : (
            renderContext && <div className="pointer-events-auto relative z-10 inline-flex min-w-0 max-w-full items-center leading-5">{renderContext(node)}</div>
          )}
          {mode === 'expression' && showMetrics && <span className="pointer-events-auto relative z-10 ml-auto inline-flex items-center gap-3 leading-5">
            {citationCount !== undefined && <Tooltip content={`${citationCount} 次被引用`}><span className="inline-flex items-center gap-1 whitespace-nowrap tabular-nums" data-tooltip={`${citationCount} 次被引用`}><Link2 size={12} />{citationCount}</span></Tooltip>}
            {contextCount !== undefined && <Tooltip content={`${contextCount} 次行动支撑`}><span className="inline-flex items-center gap-1 whitespace-nowrap tabular-nums" data-tooltip={`${contextCount} 次行动支撑`}><Footprints size={12} />{contextCount}</span></Tooltip>}
          </span>}
        </div>
      </div>
    </article>
  )
}
