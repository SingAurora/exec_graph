import { Maximize2, Minimize2 } from 'lucide-react'
import type { ActionNode } from '../../../entities/expression/model/node-types'
import type { UserProfile } from '../../../entities/profile/model/types'
import type { GraphBackgroundPreferences } from '../../../shared/ui/graph-background/model'
import { EmptyState } from '../../../shared/ui/empty-state/EmptyState'
import { ListSkeleton } from '../../../shared/ui/ListSkeleton'
import type { ProblemGraphHighlight } from '../../action-graph/lib/problemHighlight'
import { ActionGraph } from '../../action-graph/ui/ActionGraph'

type Props = {
  loading: boolean
  error: unknown
  actions: ActionNode[]
  users: UserProfile[]
  totalExpressionCount: number
  highlightedPath: ActionNode[]
  problemHighlight: ProblemGraphHighlight | null
  selectedId?: string
  hoveredNodeUuid: string | null
  readingExprIsolated: boolean
  background: GraphBackgroundPreferences
  active: boolean
  focusRequest: number
  expanded: boolean
  onToggleExpand: () => void
  onRetry: () => void
  onSelectNode: (uuid: string) => void
  onClearHighlight: () => void
}

/** 引文图详情左侧节点关系面板：涵盖加载态、报错态、孤立节点空态提示与引文图谱画布。 */
export function GraphNetworkPane({
  loading,
  error,
  actions,
  users,
  totalExpressionCount,
  highlightedPath,
  problemHighlight,
  selectedId,
  hoveredNodeUuid,
  readingExprIsolated,
  background,
  active,
  focusRequest,
  expanded,
  onToggleExpand,
  onRetry,
  onSelectNode,
  onClearHighlight,
}: Props) {
  return (
    <div className="flex min-h-[380px] flex-col overflow-hidden rounded-xl border border-line/80 bg-surface lg:min-h-0 [&>.action-graph-panel]:border-r-0">
      {loading ? (
        <div className="p-4"><ListSkeleton rows={4} compact /></div>
      ) : error ? (
        <div className="grid flex-1 place-items-center p-6 text-center">
          <EmptyState
            compact
            title="引文网络加载失败"
            description={error instanceof Error ? error.message : '请检查网络后重试'}
            action={(
              <button type="button" className="quiet-button mt-1 text-xs" onClick={onRetry}>
                重新加载
              </button>
            )}
          />
        </div>
      ) : actions.length === 0 ? (
        <div className="grid flex-1 place-items-center p-6 text-center" data-graph-network-empty>
          <EmptyState
            compact
            title={totalExpressionCount > 0 ? '暂无本图内的节点关系' : '引文网络尚未生长'}
            description={totalExpressionCount > 0
              ? `当前已有 ${totalExpressionCount} 条观点展示在右侧列表；当至少两条本图观点建立引用后，节点关系图会自动呈现。`
              : '发布观点并在本图内建立引用关系后，节点关系图会呈现在这里。'}
          />
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col">
          {readingExprIsolated && (
            <div
              data-isolated-expression-banner
              className="shrink-0 border-b border-line/70 bg-soft/60 px-3.5 py-2 text-xs text-muted"
            >
              当前观点暂未与本图其他观点建立引用，未在关系图中显示
            </div>
          )}
          <div className="flex min-h-0 flex-1 flex-col [&>.action-graph-panel]:border-r-0">
            <ActionGraph
              actions={actions}
              highlightedPath={highlightedPath}
              problemHighlight={problemHighlight}
              users={users}
              selectedId={selectedId}
              hoveredNodeUuid={hoveredNodeUuid}
              background={background}
              active={active}
              focusRequest={focusRequest}
              detailsVisible={!expanded}
              extraControls={(
                <button
                  className="action-graph-icon-button"
                  type="button"
                  title={expanded ? '恢复左右分栏' : '全宽展开节点图'}
                  onClick={onToggleExpand}
                >
                  {expanded ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
                </button>
              )}
              onSelect={onSelectNode}
              onClearHighlight={onClearHighlight}
            />
          </div>
        </div>
      )}
    </div>
  )
}
