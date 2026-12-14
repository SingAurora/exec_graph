import type { ReactNode, RefObject } from 'react'
import type { ActionDocumentMode, ActionNode } from '../../../entities/expression/model/node-types'
import type { ExpressionView } from '../../../entities/expression/model/types'
import type { ExpressionSort } from '../../../entities/expression/ui/ExpressionSortFilter'
import { ExpressionListRow } from '../../../entities/expression/ui/ExpressionListRow'
import type { UserProfile } from '../../../entities/profile/model/types'
import { EmptyState } from '../../../shared/ui/empty-state/EmptyState'
import { ListEnd } from '../../../shared/ui/ListEnd'
import { ListSkeleton } from '../../../shared/ui/ListSkeleton'
import { ExpressionPostList } from '../../expression-list/ui/ExpressionPostList'

type Props = {
  remoteFeed: boolean
  active: boolean
  isLoading: boolean
  error: Error | null
  hasFilter: boolean
  searchQuery: string
  sort: ExpressionSort
  remoteItems: ExpressionView[]
  localItems: ActionNode[]
  publicActions: ActionNode[]
  users: UserProfile[]
  hasMore: boolean
  endRef: RefObject<HTMLParagraphElement | null>
  renderContext: (node: ActionNode) => ReactNode
  onRetry: () => void
  onSelectTag?: (tag: string) => void
  onOpenExpression?: (graphUuid: string, nodeUuid: string) => void
  onOpenNode: (node: Pick<ActionNode, 'graphUuid' | 'uuid'>, mode: ActionDocumentMode) => void
  onOpenGraph: (id: string) => void
}

/** 发现页「观点」Tab 列表视图：负责远端流加载/报错/空态/分页以及本地回退列表渲染。 */
export function DiscoveryExpressionsPane({
  remoteFeed,
  active,
  isLoading,
  error,
  hasFilter,
  searchQuery,
  sort,
  remoteItems,
  localItems,
  publicActions,
  users,
  hasMore,
  endRef,
  renderContext,
  onRetry,
  onSelectTag,
  onOpenExpression,
  onOpenNode,
  onOpenGraph,
}: Props) {
  if (remoteFeed && isLoading) {
    return (
      <div className="pt-5"><ListSkeleton rows={3} /></div>
    )
  }
  if (remoteFeed && error) {
    return (
      <div className="empty-state">
        <p className="text-coral">{error.message}</p>
        <button type="button" className="quiet-button" onClick={onRetry}>重试</button>
      </div>
    )
  }
  if (remoteFeed) {
    if (remoteItems.length === 0) {
      return hasFilter ? (
        <EmptyState compact title="没有找到匹配的观点" description="换个关键词或私有标签试试" />
      ) : (
        <EmptyState title="还没有公开的观点" />
      )
    }
    return (
      <div className="min-w-0">
        <section className="divide-y divide-line/60">
          {remoteItems.map((expr) => (
            <ExpressionListRow
              key={expr.uuid}
              expression={expr}
              searchQuery={searchQuery}
              onSelectTag={onSelectTag}
              onOpen={(item) => {
                if (onOpenExpression) onOpenExpression(item.graphUuid, item.uuid)
                else onOpenNode({ graphUuid: item.graphUuid, uuid: item.uuid }, 'expression')
              }}
              onOpenGraph={onOpenGraph}
            />
          ))}
        </section>
        <ListEnd ref={endRef} hasMore={hasMore} className="py-7" />
      </div>
    )
  }
  return (
    <ExpressionPostList
      key={`${searchQuery}:${sort}`}
      nodes={localItems}
      actions={publicActions}
      users={users}
      mode="expression"
      searchQuery={searchQuery}
      infinite
      showEnd
      active={active}
      onExplore={onOpenNode}
      renderContext={renderContext}
    />
  )
}
