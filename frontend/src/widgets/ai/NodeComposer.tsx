import type { ActionNode } from '../../entities/action/model/types'
import { getNodeCode } from '../../entities/action/lib/node-code'
import type { DraftScope } from '../../entities/draft/api/drafts'
import type { AccountProfile } from '../../entities/profile/api/profiles'
import type { UserProfile } from '../../entities/profile/model/types'
import type { CreateActionInput } from '../../features/action/api/commands'
import { getMarkdownSummary } from '../../shared/lib/markdownSummary'
import { ActionMarkdownEditor } from './ActionMarkdownEditor'

/** 直接创建行动节点：空图创建唯一开始节点，非空图经由节点详情页的接续入口传入父节点；支持 Markdown 编辑预览与云端草稿保护。 */
export function NodeComposer({ graphUuid, parent, draftScope, users = [], profile, onBack, onConfirm }: {
  graphUuid: string
  parent?: ActionNode
  draftScope?: DraftScope
  users?: UserProfile[]
  profile: AccountProfile
  onBack: () => void
  onConfirm: (input: CreateActionInput) => Promise<boolean>
}) {
  void profile
  const usersById = new Map(users.map((user) => [user.uuid, user]))
  const parentAuthorName = parent
    ? (usersById.get(parent.authorUuid)?.name ?? parent.author?.name ?? parent.authorUuid)
    : ''
  const parentSummaryRaw = parent
    ? (getMarkdownSummary(parent.objectiveMarkdown ?? parent.markdown) || parent.title || '行动')
    : ''
  const parentSummaryChars = [...parentSummaryRaw]
  const parentSummary = parentSummaryChars.length > 80
    ? `${parentSummaryChars.slice(0, 80).join('')}…`
    : parentSummaryRaw

  return (
    <ActionMarkdownEditor
      title={parent ? '接续行动' : '创建行动'}
      badge={parent ? `接续节点 ${getNodeCode(parent)}` : '起始节点'}
      draftScope={draftScope}
      defaultView="edit"
      placeholder="支持 Markdown 记录实验过程、步骤细节与观测结果。"
      submitLabel="发布行动"
      submittingLabel="发布中…"
      onBack={onBack}
      contextBar={parent ? (
        <section className="grid gap-1 rounded-lg border border-line bg-soft/60 px-4 py-2.5">
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
            <span className="font-medium text-ink">接续自</span>
            <span>·</span>
            <span>节点 {getNodeCode(parent)}</span>
            <span>·</span>
            <span>{parentAuthorName}</span>
          </div>
          <p className="text-sm leading-6 text-ink/90">{parentSummary}</p>
        </section>
      ) : undefined}
      onSubmit={(actionMarkdown) => onConfirm({
        graphUuid,
        parentUuid: parent?.uuid,
        parentVersion: parent?.version,
        actionMarkdown,
      })}
    />
  )
}
