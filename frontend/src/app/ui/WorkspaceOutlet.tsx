import { NodeComposer } from '../../widgets/ai/NodeComposer'
import { ExpressionWorkspace } from '../../widgets/ai/ExpressionWorkspace'
import type { ActionNode } from '../../entities/action/model/types'
import type { GenerationView } from '../../features/action-generation/api/generation'
import type { CreateActionInput } from '../../features/action/api/commands'
import type { Graph } from '../../entities/graph/model/types'
import type { AccountProfile } from '../../entities/profile/api/profiles'
import type { UserProfile } from '../../entities/profile/model/types'
import type { DraftScope } from '../../entities/draft/api/drafts'

type WorkspaceMode = 'action' | 'expression'

type WorkspaceOutletProps = {
  mode: WorkspaceMode
  graph?: Graph
  parent?: ActionNode
  parentUuid?: string
  node?: ActionNode & { version: number }
  actions: ActionNode[]
  profile: AccountProfile
  users: UserProfile[]
  onBack: (graphUuid: string) => void
  onConfirmAction: (input: CreateActionInput) => Promise<boolean>
  onConfirmExpression: (input: NonNullable<GenerationView['updateExpression']>) => Promise<boolean>
}

/** 发布页只保留行动和表达两个工作区。 */
export function WorkspaceOutlet({ mode, graph, parent, parentUuid, node, actions, profile, users, onBack, onConfirmAction, onConfirmExpression }: WorkspaceOutletProps) {
  const graphActions = graph ? actions.filter((item) => item.graphUuid === graph.uuid) : []

  if (mode === 'expression') {
    if (!node) return <WorkspaceFallback />
    return (
      <ExpressionWorkspace
        draftScope={{ type: 'expression', graphUuid: node.graphUuid, nodeUuid: node.uuid } satisfies DraftScope}
        key={profile.uuid + ':expression-' + node.uuid}
        node={node}
        actions={graphActions}
        profileName={profile.name} profileUuid={profile.uuid} profile={profile} users={users}
        onBack={() => onBack(node.graphUuid)} onConfirm={onConfirmExpression}
      />
    )
  }

  if (!graph || (parentUuid && !parent) || (graphActions.length > 0 && !parent)) {
    return (
      <WorkspaceFallback onBack={graph ? () => onBack(graph.uuid) : undefined} />
    )
  }

  return (
    <NodeComposer
      key={`${profile.uuid}:action-${graph.uuid}-${parent?.uuid ?? 'root'}`}
      draftScope={{ type: 'action', graphUuid: graph.uuid, parentUuid: parent?.uuid } satisfies DraftScope}
      graphUuid={graph.uuid}
      parent={parent}
      users={users}
      profile={profile}
      onBack={() => onBack(graph.uuid)}
      onConfirm={onConfirmAction}
    />
  )
}

function WorkspaceFallback({ onBack }: { onBack?: () => void }) {
  return (
    <div className="empty-state">
      <p>请先选择行动图和接续节点</p>
      {onBack ? (
        <button className="quiet-button" type="button" onClick={onBack}>返回行动图</button>
      ) : (
        <a className="quiet-button" href="#home">浏览发现</a>
      )}
    </div>
  )
}
