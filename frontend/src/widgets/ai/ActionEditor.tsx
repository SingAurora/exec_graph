import type { ActionNode } from '../../entities/action/model/types'
import { getNodeCode } from '../../entities/action/lib/node-code'
import type { DraftScope } from '../../entities/draft/api/drafts'
import type { UpdateActionInput } from '../../features/action/api/commands'
import { ActionMarkdownEditor } from './ActionMarkdownEditor'

/** 修改已有节点的行动正文：仅作者本人可用，复用 Markdown 写作台，不影响已发布表达与引用快照。 */
export function ActionEditor({ node, draftScope, onBack, onConfirm }: {
  node: ActionNode & { version: number }
  draftScope?: DraftScope
  onBack: () => void
  onConfirm: (input: UpdateActionInput) => Promise<boolean>
}) {
  return (
    <ActionMarkdownEditor
      title="修改行动"
      badge={`节点 ${getNodeCode(node)}`}
      initialMarkdown={node.objectiveMarkdown ?? node.markdown}
      initialImages={node.images}
      draftScope={draftScope}
      defaultView="edit"
      requireChange
      placeholder="支持 Markdown 修订实验过程、步骤细节与观测结果。"
      submitLabel="保存行动"
      submittingLabel="保存中…"
      onBack={onBack}
      contextBar={(
        <p className="rounded-lg bg-soft/75 px-4 py-2.5 text-xs leading-5 text-muted">
          仅修改本节点的行动记录，不会改动已发布的表达或他人引用快照。
        </p>
      )}
      onSubmit={(actionMarkdown) => onConfirm({
        nodeUuid: node.uuid,
        expectedVersion: node.version,
        actionMarkdown,
      })}
    />
  )
}
