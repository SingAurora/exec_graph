import { ChevronLeft, UsersRound } from 'lucide-react'
import { useState } from 'react'
import { ActionPostList } from '../../action-posts/ui/ActionPostList'
import type { ActionDocumentMode, ActionNode } from '../../../entities/action/model/types'
import { formatPublicationTime } from '../../../shared/lib/date'
import { ListEmptyState } from '../../../shared/ui/empty-state/EmptyState'
import { MarkdownContent } from '../../../shared/ui/MarkdownContent'
import type { UserProfile } from '../../../entities/profile/model/types'
import type { AgreementGroup } from '../../../entities/action/lib/agreement-groups'

type Props = {
  groups: AgreementGroup[]
  actions: ActionNode[]
  users: UserProfile[]
  active: boolean
  onExplore: (node: ActionNode, mode: ActionDocumentMode) => void
}

/** 约定是表达的分组索引：列表展示唯一约定，详情筛选出所有同约定表达。 */
export function AgreementGroups({ groups, actions, users, active, onExplore }: Props) {
  const [selectedKey, setSelectedKey] = useState<string>()
  const selected = groups.find((group) => group.key === selectedKey)

  if (!groups.length) return <ListEmptyState />
  if (selected) {
    return (
      <section>
        <button className="text-button" type="button" onClick={() => setSelectedKey(undefined)}>
          <ChevronLeft size={14} />返回约定列表
        </button>
        <section className="mt-3 rounded-lg border border-line bg-surface p-4">
          <MarkdownContent markdown={selected.markdown} showImageCaptions={false} allowLinks={false} imageVariant="compact" />
          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs leading-5 text-muted">
            <span>{selected.expressions.length} 条同约定表达</span>
            <span className="inline-flex items-center gap-1"><UsersRound size={13} />{selected.participantUuids.length} 人参与</span>
          </div>
        </section>
        <div className="mt-5">
          <ActionPostList nodes={selected.expressions} actions={actions} users={users} mode="expression" infinite active={active} onExplore={onExplore} />
        </div>
      </section>
    )
  }

  return (
    <section className="grid gap-4">
      {groups.map((group) => (
        <article className="rounded-lg border border-line bg-surface p-4" key={group.key}>
          <MarkdownContent markdown={group.markdown} showImageCaptions={false} allowLinks={false} imageVariant="compact" />
          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 text-xs leading-5 text-muted">
            <span>{group.expressions.length} 条同约定表达</span>
            <span className="inline-flex items-center gap-1"><UsersRound size={13} />{group.participantUuids.length} 人参与</span>
            <time dateTime={group.latestAt}>{formatPublicationTime(group.latestAt)}</time>
            <button className="text-button ml-auto" type="button" onClick={() => setSelectedKey(group.key)}>查看表达</button>
          </div>
        </article>
      ))}
    </section>
  )
}
