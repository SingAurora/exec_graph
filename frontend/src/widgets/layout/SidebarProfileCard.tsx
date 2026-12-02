import { ChevronRight } from 'lucide-react'
import type { UserProfile } from '../../entities/profile/model/types'
import { Avatar } from '../../shared/ui/Avatar'
import { GenderMark } from '../../shared/ui/profile/GenderMark'
import { ProfileBiography } from '../../entities/profile/ui/ProfileBiography'
import { ProfileCover } from '../../entities/profile/ui/ProfileCover'
import { formatMainlandLocation } from '../../entities/profile/model/mainland-regions'
import { getMarkdownSummary } from '../../shared/lib/markdownSummary'

/** Personal content totals, using the same definitions as the public profile. */
export type SidebarProfileStats = {
  actions: number
  expressions: number
}

/** Identifies the signed-in account and links to its public content categories. */
export function SidebarProfileCard({ profile, stats }: { profile: UserProfile; stats: SidebarProfileStats }) {
  const profileHref = '#profile?userUuid=' + encodeURIComponent(profile.uuid)
  const hasBioSummary = Boolean(getMarkdownSummary(profile.bio))
  const categories = [
    { tab: 'expressions', label: '表达', count: stats.expressions },
    { tab: 'actions', label: '行动', count: stats.actions },
  ]
  return (
    <section className="overflow-hidden rounded-lg border border-line bg-surface">
      <ProfileCover image={profile.backgroundImage} size="compact" />
      <div className="px-3 pb-3">
        <a
          className="group block rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal"
          href={profileHref}
          title={`查看${profile.name}的主页`}
        >
          <div className="flex items-end justify-between gap-2">
            <span className="relative -mt-6 inline-flex rounded-full border-[3px] border-surface bg-surface">
              <Avatar profile={profile} size="profile" shape="circle" />
            </span>
            <span className="mb-0.5 inline-flex items-center gap-0.5 text-[11px] font-medium text-muted/70 transition-colors group-hover:text-signal">
              主页
              <ChevronRight size={13} strokeWidth={2} className="transition-transform group-hover:translate-x-0.5" />
            </span>
          </div>
          <div className="mt-2 grid min-w-0 gap-0.5">
            <span className="flex min-w-0 items-center gap-1.5 text-sm font-semibold text-ink transition-colors group-hover:text-signal">
              <span className="min-w-0 truncate">{profile.name}</span>
              <span className="shrink-0">
                <GenderMark gender={profile.gender} />
              </span>
            </span>
            {profile.location && (
              <span className="truncate text-xs text-muted">{formatMainlandLocation(profile.location.code)}</span>
            )}
          </div>
        </a>
        {hasBioSummary && (
          <div className="mt-2.5">
            <ProfileBiography biography={profile.bio} markdown={profile.bioMarkdown ?? false} compact summary />
          </div>
        )}
        <nav className="mt-3 grid grid-cols-2 divide-x divide-line/60 border-t border-line/60 pt-2.5">
          {categories.map(({ tab, label, count }) => (
            <a
              className="group grid min-w-0 gap-0.5 rounded-sm py-0.5 first:pr-2.5 last:pl-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal"
              href={profileHref + '&tab=' + tab}
              title={`查看全部${label}，共 ${count} 条`}
              key={tab}
            >
              <strong className="truncate text-[17px] font-semibold leading-5 text-ink tabular-nums transition-colors group-hover:text-signal">{count}</strong>
              <span className="text-[11px] text-muted transition-colors group-hover:text-signal">{label}</span>
            </a>
          ))}
        </nav>
      </div>
    </section>
  )
}
