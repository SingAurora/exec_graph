import { useMemo, type ReactNode } from 'react'
import { Footprints, Heart, MessageCircle } from 'lucide-react'
import { useInfiniteList } from '../../../shared/lib/useInfiniteList'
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

type ActionPostListProps = {
  nodes: ActionNode[]
  actions: ActionNode[]
  users: UserProfile[]
  mode: ActionDocumentMode
  searchQuery?: string
  infinite?: boolean
  active?: boolean
  showEnd?: boolean
  unreadNodeUuids?: Set<string>
  contextPlacement?: 'top' | 'bottom'
  summaryLines?: 2 | 3
  onExplore: (node: ActionNode, mode: ActionDocumentMode) => void
  renderContext?: (node: ActionNode) => ReactNode
  renderTrailing?: (node: ActionNode) => ReactNode
}

/** 表达／行动共用内容条目；文档、用户资料和图片各有独立入口，不互相触发跳转。 */
export function ActionPostList({ nodes, actions, users, mode, searchQuery, infinite = false, active = true, showEnd, unreadNodeUuids, contextPlacement = 'bottom', summaryLines = 2, onExplore, renderContext, renderTrailing }: ActionPostListProps) {
  const contextCounts = useMemo(() => mode === 'expression'
    ? new Map(nodes.map((node) => [node.uuid, getActionContextIds(actions.filter((action) => action.graphUuid === node.graphUuid), node.uuid).size]))
    : new Map<string, number>(), [actions, nodes, mode])
  const { visibleCount, endRef, hasMore } = useInfiniteList({ itemCount: nodes.length, infinite, active })

  if (!nodes.length) return searchQuery?.trim()
    ? <EmptyState compact title={mode === 'expression' ? '没有找到匹配的表达' : '没有找到匹配的行动'} description="换个关键词试试" />
    : <ListEmptyState />
  return (
    <div className="min-w-0">
      <section>
        {(infinite ? nodes.slice(0, visibleCount) : nodes).map((node) => <ActionPostItem key={node.uuid} node={node} contextCount={contextCounts.get(node.uuid)} unread={unreadNodeUuids?.has(getActionExpression(actions, node.uuid).sourceNode?.uuid ?? node.uuid)} actions={actions} users={users} mode={mode} searchQuery={searchQuery} contextPlacement={contextPlacement} summaryLines={summaryLines} onExplore={onExplore} renderContext={renderContext} renderTrailing={renderTrailing} />)}
      </section>
      {(showEnd ?? infinite) && <ListEnd ref={endRef} hasMore={infinite && hasMore} className="py-8" />}
    </div>
  )
}

function ActionPostItem({ node, contextCount, unread, actions, users, mode, searchQuery, contextPlacement = 'bottom', summaryLines = 2, onExplore, renderContext, renderTrailing }: Omit<ActionPostListProps, 'nodes' | 'infinite' | 'active'> & { node: ActionNode; contextCount?: number; unread?: boolean }) {
  const author = users.find((user) => user.uuid === node.authorUuid)
  const expression = mode === 'expression' ? getActionExpression(actions, node.uuid) : undefined
  const sourceAuthorUuid = expression?.sourceNode?.expressionSupplement?.authorUuid ?? expression?.sourceNode?.authorUuid
  const sourceAuthor = users.find((user) => user.uuid === sourceAuthorUuid)
  const expressionTitle = expression?.sourceNode?.expressionTitle || node.expressionTitle
  const previewImages = expression ? (expression.markdown.trim() ? expression.sourceNode?.images ?? [] : []) : node.images
  const markdown = expression?.markdown ?? node.objectiveMarkdown ?? node.markdown
  const summary = getMarkdownSummary(markdown)
  const excerpt = searchQuery ? getSearchExcerpt(summary, searchQuery) : summary
  const openDocument = () => onExplore(node, mode)
  const documentLabel = mode === 'expression' ? '表达' : '行动'
  const showTopContext = contextPlacement === 'top' && Boolean(renderContext)
  return (
    <article className="group relative isolate min-w-0 px-1 py-4" data-node-id={node.uuid}>
      <button className="absolute inset-0 z-0 w-full cursor-pointer rounded-lg border-0 bg-transparent p-0 text-left transition hover:bg-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal" type="button" title={`阅读全文：${documentLabel}`} onClick={openDocument} />
      <div className="pointer-events-none relative">
        {showTopContext && (
          <div className="mb-1.5 flex items-center gap-x-2 gap-y-1 text-xs leading-5 text-muted">
            {unread && <span className="pointer-events-none size-1.5 shrink-0 rounded-full bg-signal" title="未读通知"/>}
            <div className="pointer-events-auto relative z-10 inline-flex min-w-0 flex-1 items-center leading-5">{renderContext!(node)}</div>
            {renderTrailing && <div className="pointer-events-auto relative z-10 ml-auto shrink-0">{renderTrailing(node)}</div>}
          </div>
        )}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-xs leading-5 text-muted">
          {!showTopContext && unread && <span className="pointer-events-none size-1.5 shrink-0 rounded-full bg-signal" title="未读通知"/>}
          <ProfilePreview profile={author} userUuid={node.authorUuid} className="pointer-events-auto relative z-10 inline-flex items-center gap-2 rounded-sm text-ink hover:text-signal focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal">
            <Avatar profile={author} label={(author?.name ?? node.authorUuid).slice(0, 1)} size="compact" /><strong className="text-sm font-medium">{author?.name ?? node.authorUuid}</strong>
          </ProfilePreview>
          <time className="pointer-events-auto relative z-10 cursor-text" dateTime={node.createdAt} title={formatFullPublicationTime(node.createdAt)}>{formatPublicationTime(node.createdAt)}</time>
          {!showTopContext && renderTrailing && <div className="pointer-events-auto relative z-10 ml-auto">{renderTrailing(node)}</div>}
        </div>
        {mode === 'expression' && expressionTitle && <h3 className="mt-2 truncate text-base font-semibold leading-[1.6] tracking-[-.02em] group-hover:text-signal" title={expressionTitle}><HighlightedText text={expressionTitle} query={searchQuery} /></h3>}
        <div className={`${mode === 'expression' && expressionTitle ? 'mt-2' : 'mt-3'}`}>
          {expression && <ExpressionSource origin={getActionExpressionOrigin(actions, node.uuid)} />}
          <p className={`${summaryLines === 3 ? 'line-clamp-3' : 'line-clamp-2'} text-sm leading-[1.85] ${summary ? 'text-copy' : 'text-muted'}`}><HighlightedText text={excerpt || `暂无${documentLabel}`} query={searchQuery} /></p>
          <RecordThumbnails images={previewImages} />
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs leading-5 text-muted">
          {expression && sourceAuthorUuid && sourceAuthorUuid !== node.authorUuid && <span className="inline-flex items-center leading-5">沿用{sourceAuthor?.name ?? sourceAuthorUuid}的表达</span>}
          {!showTopContext && renderContext && <div className="pointer-events-auto relative z-10 inline-flex min-w-0 max-w-full items-center leading-5">{renderContext(node)}</div>}
          {mode === 'expression' && <span className="ml-auto inline-flex items-center gap-3 leading-5">
            <span className="inline-flex items-center gap-1" title={`${node.likeCount ?? 0} 个赞`}><Heart size={12} />{node.likeCount ?? 0}</span>
            <span className="inline-flex items-center gap-1" title={`${node.commentCount ?? 0} 条评论`}><MessageCircle size={12} />{node.commentCount ?? 0}</span>
            {contextCount !== undefined && <span className="inline-flex items-center gap-1 whitespace-nowrap" title={`${contextCount} 次行动支撑`}><Footprints size={12} />{contextCount}</span>}
          </span>}
        </div>
      </div>
    </article>
  )
}
