import { ActionEditor } from '../../widgets/ai/ActionEditor'
import { NodeComposer } from '../../widgets/ai/NodeComposer'
import { ExpressionWorkspace } from '../../widgets/ai/ExpressionWorkspace'
import type { ActionNode } from '../../entities/action/model/types'
import type { GenerationView } from '../../features/action-generation/api/generation'
import type { CreateActionInput, UpdateActionInput } from '../../features/action/api/commands'
import type { Graph } from '../../entities/graph/model/types'
import type { AccountProfile } from '../../entities/profile/api/profiles'
import type { UserProfile } from '../../entities/profile/model/types'
import type { DraftScope } from '../../entities/draft/api/drafts'

type WorkspaceMode = 'action' | 'action-edit' | 'expression'

type WorkspaceOutletProps = {
  mode: WorkspaceMode
  graph?: Graph
  parent?: ActionNode
  parentUuid?: string
  problemUuid?: string
  node?: ActionNode & { version: number }
  actions: ActionNode[]
  profile: AccountProfile
  users: UserProfile[]
  onBack: (graphUuid: string, problemUuid?: string) => void
  onConfirmAction: (input: CreateActionInput) => Promise<boolean>
  onConfirmActionEdit: (input: UpdateActionInput) => Promise<boolean>
  onConfirmExpression: (input: NonNullable<GenerationView['updateExpression']>) => Promise<boolean>
}

/** 发布页保留创建行动、修改行动和生成／修改表达三个工作区。 */
export function WorkspaceOutlet({ mode, graph, parent, parentUuid, problemUuid, node, actions, profile, users, onBack, onConfirmAction, onConfirmActionEdit, onConfirmExpression }: WorkspaceOutletProps) {
  const graphActions = graph ? actions.filter((item) => item.graphUuid === graph.uuid) : []

  if (mode === 'action-edit') {
    if (!node || node.authorUuid !== profile.uuid) {
      return (
        <WorkspaceFallback onBack={graph ? () => onBack(graph.uuid, problemUuid) : undefined} />
      )
    }
    return (
      <ActionEditor
        key={`${profile.uuid}:action-edit-${node.uuid}`}
        draftScope={{ type: 'action', graphUuid: node.graphUuid, nodeUuid: node.uuid } satisfies DraftScope}
        node={node}
        onBack={() => onBack(node.graphUuid, problemUuid)}
        onConfirm={onConfirmActionEdit}
      />
    )
  }

  if (mode === 'expression') {
    if (!node) return <WorkspaceFallback />
    return (
      <ExpressionWorkspace
        draftScope={{ type: 'expression', graphUuid: node.graphUuid, nodeUuid: node.uuid } satisfies DraftScope}
        key={profile.uuid + ':expression-' + node.uuid}
        node={node}
        problemUuid={problemUuid}
        actions={graphActions}
        profileName={profile.name} profileUuid={profile.uuid} profile={profile} users={users}
        onBack={() => onBack(node.graphUuid, problemUuid)} onConfirm={onConfirmExpression}
      />
    )
  }

  if (!graph || (parentUuid && !parent) || (graphActions.length > 0 && !parent)) {
    return (
      <WorkspaceFallback onBack={graph ? () => onBack(graph.uuid, problemUuid) : undefined} />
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
      onBack={() => onBack(graph.uuid, problemUuid)}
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
