import type { ProfileHighlightEntry } from '../../entities/action/lib/profile-highlights'
import type { ActionDocumentMode, ActionNode } from '../../entities/action/model/types'
import type { Graph } from '../../entities/graph/model/types'
import type { UserProfile } from '../../entities/profile/model/types'
import { ActionPostList } from '../action-posts/ui/ActionPostList'
import { getNodeCode } from '../../entities/action/lib/node-code'

/** 精选沿用表达流条目。 */
export function ProfileHighlightItem({ entry: { node }, actions, graphs, users, onOpenNode }: {
  entry: ProfileHighlightEntry
  actions: ActionNode[]
  graphs: Graph[]
  users: UserProfile[]
  onOpenNode: (node: ActionNode, mode: ActionDocumentMode) => void
}) {
  return (
    <ActionPostList nodes={[node]} actions={actions} users={users} mode="expression" dividers={false} onExplore={onOpenNode}
      renderContext={() => <button type="button" className="max-w-full truncate border-0 bg-transparent p-0 text-left text-xs text-muted hover:text-signal" onClick={() => onOpenNode(node, 'expression')} title="查看表达的行动背景">
        {graphs.find((graph) => graph.uuid === node.graphUuid) ? `${graphs.find((graph) => graph.uuid === node.graphUuid)?.title} · ${getNodeCode(node)}` : `行动 ${getNodeCode(node)}`}
      </button>} />
  )
}
