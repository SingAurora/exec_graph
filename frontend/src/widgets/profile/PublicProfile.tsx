import type { ComponentProps } from 'react'
import { getPublishedExpressions } from '../../entities/action/lib/published'
import type { ActionReference } from '../../entities/action/lib/references'
import type { ActionDocumentMode, ActionNode } from '../../entities/action/model/types'
import type { Graph } from '../../entities/graph/model/types'
import type { ProfileCitationDirection, ProfileStats } from '../../entities/profile/api/profiles'
import type { UserProfile } from '../../entities/profile/model/types'
import { ProfileCover } from '../../entities/profile/ui/ProfileCover'
import { ProfileBiography } from '../../entities/profile/ui/ProfileBiography'
import { ProfileStatsRow } from '../../entities/profile/ui/ProfileStatsRow'
import { formatMainlandLocation } from '../../entities/profile/model/mainland-regions'
import { Avatar } from '../../shared/ui/Avatar'
import { ImagePreviewTrigger } from '../../shared/ui/ImagePreviewTrigger'
import { GenderMark } from '../../shared/ui/profile/GenderMark'
import { ActivityFeed, type ActivityTab } from '../feed/ActivityFeed'
import { FollowButton } from '../../features/follow/ui/FollowButton'
import { CreateGraphButton } from '../../features/graph/ui/CreateGraphButton'
import type { CreateGraphInput } from '../../features/graph/model/types'
import { ProfileHome } from './ProfileHome'
import { ProfileHighlights } from './ProfileHighlights'

/** 本人与他人共用的公开主页，组织主页展示（精选表达与时间线）以及内容明细栏目。 */
export function PublicProfile({ profile, currentUserUuid, following, users, graphs, actions, highlightItems, highlightActions, highlightGraphs, active, activityTabRequest, tab, onTabChange, citationDirection, onCitationDirectionChange, citationsLoading, stats, onCreateGraph, onSetUserFollow, onOpenGraph, onOpenNode, onOpenReference }: {
  profile: UserProfile; currentUserUuid: string; following: boolean; users: UserProfile[]
  graphs: Graph[]; actions: ActionNode[]
  highlightItems?: ActionNode[]; highlightActions?: ActionNode[]; highlightGraphs?: Graph[]
  active?: boolean
  activityTabRequest?: ComponentProps<typeof ActivityFeed>['tabRequest']
  tab?: ActivityTab
  onTabChange?: (tab: ActivityTab) => void
  citationDirection?: ProfileCitationDirection
  onCitationDirectionChange?: (direction: ProfileCitationDirection) => void
  citationsLoading?: boolean
  stats?: ProfileStats
  onCreateGraph?: (input: CreateGraphInput) => void
  onSetUserFollow: (id: string, following: boolean) => boolean | Promise<boolean>; onOpenGraph: (id: string) => void
  onOpenNode: (node: ActionNode, mode: ActionDocumentMode) => void
  onOpenReference?: (reference: ActionReference) => void
}) {
  const authorActions = actions.filter((node) => node.authorUuid === profile.uuid)
  const related = graphs.filter((graph) => graph.ownerUuid === profile.uuid)
  const expressionCount = stats?.expressions ?? getPublishedExpressions(actions).filter((node) => node.authorUuid === profile.uuid).length
  const profileStats: ProfileStats = {
    expressions: expressionCount,
    actions: stats?.actions ?? authorActions.length,
    citations: stats?.citations ?? 0,
  }
  const self = profile.uuid === currentUserUuid
  const avatar = <Avatar profile={profile} size="xlarge" shape="circle" />
  return (
    <section>
      <ActivityFeed
        actions={actions}
        graphs={graphs}
        users={users}
        authorUuids={[profile.uuid]}
        graphItems={related}
        active={active}
        tabRequest={activityTabRequest}
        tab={tab}
        onTabChange={onTabChange}
        citationDirection={citationDirection}
        onCitationDirectionChange={onCitationDirectionChange}
        citationsLoading={citationsLoading}
        contentHeaderTrailing={!self ? (
          <span className="inline-flex min-w-0 items-center gap-2 pb-1 text-xs text-muted">
            <Avatar profile={profile} size="tiny" shape="circle" />
            <span className="max-w-36 truncate font-medium text-ink">{profile.name}</span>
          </span>
        ) : undefined}
        home={(homeActive) => (
          <div className="pt-4">
            <header className="border-b border-line pb-5">
              <ProfileCover image={profile.backgroundImage} size="header" preview />
              <div className="relative -mt-12 flex items-end justify-between gap-4 px-5"><span className="inline-flex shrink-0 rounded-full border-4 border-paper bg-paper">{profile.avatar.trim() ? <ImagePreviewTrigger image={{ url: profile.avatar.trim(), alt: profile.name + '的头像' }} className="inline-flex rounded-full">{avatar}</ImagePreviewTrigger> : avatar}</span>
                {!self && <FollowButton kind="user" name={profile.name} following={following} onChange={(next) => onSetUserFollow(profile.uuid, next)} />}
              </div>
              <div className="mt-2 grid min-w-0 gap-0.5 px-6">
                <h2 className="flex min-w-0 items-center gap-1.5 text-xl font-semibold" title={profile.name}><span className="min-w-0 truncate">{profile.name}</span><span className="shrink-0"><GenderMark gender={profile.gender} /></span></h2>
                {profile.location && <p className="text-sm text-muted">{formatMainlandLocation(profile.location.code)}</p>}
                <ProfileStatsRow stats={profileStats} size="regular" className="mt-1.5" />
              </div>
              <div className="mt-3 px-5"><ProfileBiography biography={profile.bio} markdown={profile.bioMarkdown ?? false} /></div>
            </header>
            <ProfileHighlights
              profile={profile}
              self={self}
              actions={actions}
              graphs={graphs}
              highlightItems={highlightItems}
              highlightActions={highlightActions}
              highlightGraphs={highlightGraphs}
              onOpenNode={onOpenNode}
              onOpenGraph={onOpenGraph}
            />
            <ProfileHome userUuid={profile.uuid} actions={actions} graphs={graphs} active={homeActive} onOpenNode={onOpenNode} onOpenGraph={onOpenGraph} />
          </div>
        )}
        graphToolbar={self && onCreateGraph && <div className="flex items-center justify-between gap-3 pt-4"><a href="#graphs" className="text-button text-xs">管理行动图</a><CreateGraphButton onCreate={onCreateGraph} compact /></div>}
        onOpenNode={onOpenNode}
        onOpenReference={onOpenReference}
        onOpenGraph={onOpenGraph}
      />
    </section>
  )
}
