import { useEffect, type ComponentProps } from 'react'
import { getProfileActivity } from '../../entities/profile/lib/profile-activity'
import { getProfileHighlightCandidates } from '../../entities/profile/lib/profile-highlights'
import { getPublishedExpressions } from '../../entities/expression/lib/published'
import type { ActionDocumentMode, ActionNode } from '../../entities/expression/model/node-types'
import type { ExpressionSort } from '../../entities/expression/ui/ExpressionSortFilter'
import type { ExpressionView } from '../../entities/expression/model/types'
import type { Graph } from '../../entities/graph/model/types'
import type { GraphSort } from '../../entities/graph/ui/GraphSortFilter'
import type { PersonalActionView } from '../../entities/personal-action/model/types'
import type { PersonalActionSort } from '../../entities/personal-action/ui/ActionSortFilter'
import type { ProblemFeedSort, ProblemView } from '../../entities/problem/model/types'
import type { ProfileCitationNetwork as ProfileCitationNetworkData, ProfileStats } from '../../entities/profile/api/profiles'
import type { UserProfile } from '../../entities/profile/model/types'
import type { UserSkillView } from '../../entities/skill/model/types'
import { ProfileCover } from '../../entities/profile/ui/ProfileCover'
import { ProfileBiography } from '../../entities/profile/ui/ProfileBiography'
import { ProfileStatsRow } from '../../entities/profile/ui/ProfileStatsRow'
import { formatProfileLocation } from '../../entities/profile/lib/format-location'
import { setCurrentRouteTitle } from '../../shared/lib/navigation'
import { Avatar } from '../../shared/ui/Avatar'
import { EmptyState } from '../../shared/ui/empty-state/EmptyState'
import { ImagePreviewTrigger } from '../../shared/ui/ImagePreviewTrigger'
import { ListSkeleton } from '../../shared/ui/ListSkeleton'
import { GenderMark } from '../../shared/ui/profile/GenderMark'
import { ActivityFeed, type ActivityDetailTab, type ActivityTab } from '../feed/ActivityFeed'
import { FollowButton } from '../../features/follow/ui/FollowButton'
import { CreateGraphButton } from '../../features/graph/ui/CreateGraphButton'
import type { CreateGraphInput } from '../../features/graph/model/types'
import { ProfileCitationNetwork } from './ProfileCitationNetwork'
import { ProfileHome } from './ProfileHome'
import { ProfileHighlights } from './ProfileHighlights'
import { ProfileSkillsSection } from './ProfileSkillsSection'

/** 本人与他人共用的公开主页，组织主页展示（精选观点、引用关系与时间线）以及内容明细栏目。 */
export function PublicProfile({ profile, currentUserUuid, following, users, graphs, actions, expressionItems, actionItems, paperExpressions, personalActions, graphItems, homeActions, homeGraphs, problems = [], highlightItems, highlightActions, highlightGraphs, highlightsLoading = false, citationNetwork, citationNetworkLoading = false, homeActionsLoading = false, skills = [], skillsLoading = false, active, remote = false, activityTabRequest, tab, onTabChange, submittedQueries, onSearchSubmit, expressionSort, onExpressionSortChange, problemSort, onProblemSortChange, actionSort, onActionSortChange, graphSort, onGraphSortChange, totals, expressionsLoading, actionsLoading, problemsLoading, problemsLoaded, graphsLoading, graphsLoaded, tabErrors, onRetryTab, hasMore, loadingMore, onLoadMore, stats, onCreateGraph, onSetUserFollow, onOpenGraph, onOpenNode, onOpenProblem }: {
  profile: UserProfile; currentUserUuid: string; following: boolean; users: UserProfile[]
  graphs: Graph[]; actions: ActionNode[]
  expressionItems?: ActionNode[]; actionItems?: ActionNode[]; graphItems?: Graph[]
  paperExpressions?: ExpressionView[]; personalActions?: PersonalActionView[]
  homeActions?: ActionNode[]; homeGraphs?: Graph[]
  problems?: ProblemView[]
  highlightItems?: ActionNode[]; highlightActions?: ActionNode[]; highlightGraphs?: Graph[]
  highlightsLoading?: boolean
  citationNetwork?: ProfileCitationNetworkData
  citationNetworkLoading?: boolean
  homeActionsLoading?: boolean
  skills?: UserSkillView[]
  skillsLoading?: boolean
  active?: boolean
  remote?: boolean
  activityTabRequest?: ComponentProps<typeof ActivityFeed>['tabRequest']
  tab?: ActivityTab
  onTabChange?: (tab: ActivityTab) => void
  submittedQueries?: Partial<Record<ActivityDetailTab, string>>
  onSearchSubmit?: (tab: ActivityDetailTab, keyword: string) => void
  expressionSort?: ExpressionSort
  onExpressionSortChange?: (sort: ExpressionSort) => void
  problemSort?: ProblemFeedSort
  onProblemSortChange?: (sort: ProblemFeedSort) => void
  actionSort?: PersonalActionSort
  onActionSortChange?: (sort: PersonalActionSort) => void
  graphSort?: GraphSort
  onGraphSortChange?: (sort: GraphSort) => void
  totals?: Partial<Record<ActivityDetailTab, number>>
  expressionsLoading?: boolean
  actionsLoading?: boolean
  problemsLoading?: boolean
  problemsLoaded?: boolean
  graphsLoading?: boolean
  graphsLoaded?: boolean
  tabErrors?: Partial<Record<ActivityDetailTab, string | null>>
  onRetryTab?: Partial<Record<ActivityDetailTab, () => void>>
  hasMore?: Partial<Record<ActivityDetailTab, boolean>>
  loadingMore?: Partial<Record<ActivityDetailTab, boolean>>
  onLoadMore?: Partial<Record<ActivityDetailTab, () => void>>
  stats?: ProfileStats
  onCreateGraph?: (input: CreateGraphInput) => void
  onSetUserFollow: (id: string, following: boolean) => boolean | Promise<boolean>; onOpenGraph: (id: string) => void
  onOpenNode: (node: Pick<ActionNode, 'graphUuid' | 'uuid'>, mode: ActionDocumentMode) => void
  onOpenProblem?: (graphUuid: string, problemUuid: string) => void
}) {
  const effectiveHomeActions = homeActions ?? actions
  const effectiveHomeGraphs = homeGraphs ?? graphs
  const authorActions = effectiveHomeActions.filter((node) => node.authorUuid === profile.uuid)
  const related = graphItems ?? graphs.filter((graph) => graph.ownerUuid === profile.uuid)
  const expressionCount = stats?.expressions ?? getPublishedExpressions(effectiveHomeActions).filter((node) => node.authorUuid === profile.uuid).length
  const profileStats: ProfileStats = {
    expressions: expressionCount,
    actions: stats?.actions ?? authorActions.length,
    citations: stats?.citations ?? 0,
    adoptCitations: stats?.adoptCitations,
    doubtCitations: stats?.doubtCitations,
    rejectCitations: stats?.rejectCitations,
  }
  const self = profile.uuid === currentUserUuid
  useEffect(() => {
    if (active && !self && profile.name) setCurrentRouteTitle(profile.name)
  }, [active, self, profile.name])
  const hasHighlights = highlightItems !== undefined
    ? highlightItems.some((node) => Boolean(node.expressionMarkdown?.trim()))
    : Boolean(
        profile.highlights?.expressionNodeUuids?.length &&
        getProfileHighlightCandidates(effectiveHomeActions, profile.uuid).some(({ node }) =>
          profile.highlights?.expressionNodeUuids?.includes(node.uuid),
        ),
      )
  const hasCitations = (citationNetwork?.peers?.length ?? 0) > 0
  const hasSkills = skills.length > 0
  const hasTimeline = getProfileActivity(effectiveHomeActions, profile.uuid).length > 0
  const homePending = Boolean(highlightsLoading || citationNetworkLoading || homeActionsLoading || skillsLoading)
  const visitorHomeLoading = !self && homePending && !hasHighlights && !hasCitations && !hasSkills && !hasTimeline
  const visitorHomeEmpty = !self && !homePending && !hasHighlights && !hasCitations && !hasSkills && !hasTimeline
  const avatar = <Avatar profile={profile} size="xlarge" shape="circle" />
  return (
    <section className="flex min-h-0 flex-1 flex-col overflow-y-clip max-[800px]:h-auto max-[800px]:overflow-visible">
      <ActivityFeed
        actions={actions}
        expressionItems={expressionItems}
        actionItems={actionItems}
        paperExpressions={paperExpressions}
        personalActions={personalActions}
        self={self}
        graphs={graphs}
        users={users}
        authorUuids={[profile.uuid]}
        graphItems={related}
        problemItems={problems}
        active={active}
        remote={remote}
        tabRequest={activityTabRequest}
        tab={tab}
        onTabChange={onTabChange}
        submittedQueries={submittedQueries}
        onSearchSubmit={onSearchSubmit}
        expressionSort={expressionSort}
        onExpressionSortChange={onExpressionSortChange}
        problemSort={problemSort}
        onProblemSortChange={onProblemSortChange}
        actionSort={actionSort}
        onActionSortChange={onActionSortChange}
        graphSort={graphSort}
        onGraphSortChange={onGraphSortChange}
        totals={totals}
        expressionsLoading={expressionsLoading}
        actionsLoading={actionsLoading}
        problemsLoading={problemsLoading}
        graphsLoading={graphsLoading}
        tabErrors={tabErrors}
        onRetryTab={onRetryTab}
        hasMore={hasMore}
        loadingMore={loadingMore}
        onLoadMore={onLoadMore}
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
                {Boolean(currentUserUuid) && !self && <FollowButton kind="user" name={profile.name} following={following} onChange={(next) => onSetUserFollow(profile.uuid, next)} />}
              </div>
              <div className="mt-2 grid min-w-0 gap-0.5 px-6">
                <h2 className="flex min-w-0 items-center gap-1.5 text-xl font-semibold" title={profile.name}><span className="min-w-0 truncate">{profile.name}</span><span className="shrink-0"><GenderMark gender={profile.gender} /></span></h2>
                {profile.location && <p className="text-sm text-muted">{formatProfileLocation(profile.location)}</p>}
                <ProfileStatsRow stats={profileStats} size="regular" className="mt-1.5" />
              </div>
              <div className="mt-3 px-5"><ProfileBiography biography={profile.bio} markdown={profile.bioMarkdown ?? false} /></div>
            </header>
            <ProfileHighlights
              profile={profile}
              self={self}
              actions={effectiveHomeActions}
              graphs={effectiveHomeGraphs}
              highlightItems={highlightItems}
              highlightActions={highlightActions}
              highlightGraphs={highlightGraphs}
              onOpenNode={onOpenNode}
              onOpenGraph={onOpenGraph}
            />
            <ProfileCitationNetwork
              profile={profile}
              self={self}
              network={citationNetwork}
              loading={citationNetworkLoading}
            />
            <ProfileSkillsSection
              skills={skills}
              currentUserUuid={currentUserUuid}
            />
            <ProfileHome
              userUuid={profile.uuid}
              self={self}
              actions={effectiveHomeActions}
              graphs={effectiveHomeGraphs}
              active={homeActive}
              onOpenNode={onOpenNode}
              onOpenGraph={onOpenGraph}
            />
            {visitorHomeLoading && (
              <div className="py-6">
                <ListSkeleton rows={3} />
              </div>
            )}
            {visitorHomeEmpty && (
              <div className="py-12" data-profile-empty="visitor">
                <EmptyState
                  title="TA 还没有公开动态"
                  description="发布观点、产生引用互动或记录行动后，这里会呈现 TA 的思想轨迹。"
                />
              </div>
            )}
          </div>
        )}
        actionCreateAction={undefined}
        graphCreateAction={self && onCreateGraph ? <CreateGraphButton onCreate={onCreateGraph} /> : undefined}
        graphEmptyTitle={self && graphsLoaded ? '你还没有创建过引文图' : undefined}
        problemEmptyTitle={self && problemsLoaded ? '你还没有发起过问题' : undefined}
        onOpenNode={onOpenNode}
        onOpenProblem={onOpenProblem}
        onOpenGraph={onOpenGraph}
      />
    </section>
  )
}
