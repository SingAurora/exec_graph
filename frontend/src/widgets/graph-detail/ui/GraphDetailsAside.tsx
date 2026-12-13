import type { Graph } from '../../../entities/graph/model/types'
import { GraphPreviewCard } from '../../../entities/graph/ui/GraphPreview'
import type { UserProfile } from '../../../entities/profile/model/types'
import { ProfilePreview } from '../../../entities/profile/ui/ProfilePreview'
import { Avatar } from '../../../shared/ui/Avatar'

type GraphDetailsAsideProps = {
  graph: Graph
  users: UserProfile[]
}

const participantPreviewLimit = 5

/** 引文图左侧边栏资料卡：与悬浮引文图资料卡共用 GraphPreviewCard 结构，并在底部附带参与者头像。 */
export function GraphDetailsAside({ graph, users }: GraphDetailsAsideProps) {
  const participantUuids = graph.participantUuids ?? []
  const remainingParticipantCount = Math.max(0, participantUuids.length - participantPreviewLimit)
  const participantsNode = participantUuids.length > 0 ? (
    <section className="mt-3 min-w-0">
      <h4 className="text-[11px] font-medium leading-4 text-muted">参与者</h4>
      <ul className="mt-1.5 flex flex-wrap gap-1.5">
        {participantUuids.slice(0, participantPreviewLimit).map((id) => {
          const profile = users.find((user) => user.uuid === id)
          const name = profile?.name || id
          return (
            <li key={id} className="flex">
              <ProfilePreview profile={profile} userUuid={id} className="inline-flex rounded-lg transition hover:opacity-80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal">
                <Avatar profile={profile} label={name} size="compact" />
              </ProfilePreview>
            </li>
          )
        })}
        {remainingParticipantCount > 0 && (
          <li className="inline-flex h-7 min-w-7 items-center justify-center rounded-lg bg-soft px-1 text-xs font-medium tabular-nums text-muted" title={`还有 ${remainingParticipantCount} 位参与者`}>
            +{remainingParticipantCount}
          </li>
        )}
      </ul>
    </section>
  ) : undefined

  return (
    <aside className="min-w-0 overflow-hidden rounded-lg border border-line bg-surface">
      <GraphPreviewCard
        graph={graph}
        graphUuid={graph.uuid}
        variant="sidebar"
        participants={participantsNode}
      />
    </aside>
  )
}
