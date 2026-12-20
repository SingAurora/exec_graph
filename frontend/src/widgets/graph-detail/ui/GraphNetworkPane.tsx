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
  highlightedPath: ActionNode[]
  problemHighlight: ProblemGraphHighlight | null
  selectedId?: string
  hoveredNodeUuid: string | null
  background: GraphBackgroundPreferences
  active: boolean
  focusRequest: number
  expanded: boolean
  onToggleExpand: () => void
  onRetry: () => void
  onSelectNode: (uuid: string) => void
  onClearHighlight: () => void
}

/** 引文图详情左侧节点关系面板：涵盖加载态、报错态、无观点空态提示与引文图谱画布。 */
export function GraphNetworkPane({
  loading,
  error,
  actions,
  users,
  highlightedPath,
  problemHighlight,
  selectedId,
  hoveredNodeUuid,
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
            title="引文网络尚未生长"
            description="这张引文图还没有观点，发布观点后会呈现在这里。"
          />
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col">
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
