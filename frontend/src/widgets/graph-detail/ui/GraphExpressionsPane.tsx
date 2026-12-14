import type { RefObject } from 'react'
import type { ExpressionView } from '../../../entities/expression/model/types'
import { ExpressionListRow } from '../../../entities/expression/ui/ExpressionListRow'
import { EmptyState } from '../../../shared/ui/empty-state/EmptyState'
import { ListEnd } from '../../../shared/ui/ListEnd'
import { ListSkeleton } from '../../../shared/ui/ListSkeleton'

type GraphExpressionsPaneProps = {
  searchQuery: string
  hasFilter?: boolean
  items: ExpressionView[]
  total: number
  loading: boolean
  error: unknown
  hasMore: boolean
  isAuthenticated: boolean
  endRef: RefObject<HTMLParagraphElement | null>
  onRetry: () => void
  onHoverChange: (uuid: string | null) => void
  onOpenExpression: (uuid: string) => void
  onSelectTag?: (tag: string) => void
}

/** 引文图右侧「观点」列表 Tab 内容区。 */
export function GraphExpressionsPane({
  searchQuery,
  hasFilter = Boolean(searchQuery),
  items,
  total,
  loading,
  error,
  hasMore,
  isAuthenticated,
  endRef,
  onRetry,
  onHoverChange,
  onOpenExpression,
  onSelectTag,
}: GraphExpressionsPaneProps) {
  if (loading) {
    return (
      <div className="pt-4"><ListSkeleton rows={3} /></div>
    )
  }
  if (error) {
    return (
      <EmptyState
        compact
        title="观点列表加载失败"
        description={error instanceof Error ? error.message : '请检查网络后重试'}
        action={(
          <button type="button" className="quiet-button mt-1 text-xs" onClick={onRetry}>
            重新加载
          </button>
        )}
      />
    )
  }
  if (items.length === 0) {
    return hasFilter ? (
      <EmptyState compact title="没有找到匹配的观点" description="换个关键词或私有标签试试" />
    ) : (
      <EmptyState
        title="这张引文图还没有发布观点"
        description={isAuthenticated ? '点击右上角「写观点」，选用你的个人行动依据与固定 AI 对话生成第一条观点。' : '当前引文图暂无公开观点。'}
      />
    )
  }
  return (
    <div className="min-w-0">
      {hasFilter && (
        <p className="pb-2 text-xs leading-5 text-muted">找到 {total} 条观点</p>
      )}
      <section className="divide-y divide-line/60">
        {items.map((expr) => (
          <div
            key={expr.uuid}
            onMouseEnter={() => onHoverChange(expr.uuid)}
            onMouseLeave={() => onHoverChange(null)}
          >
            <ExpressionListRow
              expression={expr}
              searchQuery={searchQuery}
              showGraphLink={false}
              onSelectTag={onSelectTag}
              onOpen={(item) => {
                onHoverChange(null)
                onOpenExpression(item.uuid)
              }}
            />
          </div>
        ))}
      </section>
      <ListEnd ref={endRef} hasMore={hasMore} className="py-7" />
    </div>
  )
}
