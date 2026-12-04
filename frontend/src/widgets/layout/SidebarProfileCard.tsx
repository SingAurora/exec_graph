import { useEffect, useRef, useState } from 'react'
import { ChevronRight } from 'lucide-react'
import type { UserProfile } from '../../entities/profile/model/types'
import { Avatar } from '../../shared/ui/Avatar'
import { GenderMark } from '../../shared/ui/profile/GenderMark'
import { ProfileBiography } from '../../entities/profile/ui/ProfileBiography'
import { ProfileStatsRow } from '../../entities/profile/ui/ProfileStatsRow'
import { hasCompactBiography } from '../../entities/profile/lib/biography'
import type { ProfileStats } from '../../entities/profile/api/profiles'
import { ProfileCover } from '../../entities/profile/ui/ProfileCover'
import { formatMainlandLocation } from '../../entities/profile/model/mainland-regions'

/** Personal content totals, using the same definitions as the public profile. */
export type SidebarProfileStats = Omit<ProfileStats, 'citations'> & { citations?: number }

/** Identifies the signed-in account and links to its public content categories. */
export function SidebarProfileCard({ profile, stats }: { profile: UserProfile; stats: SidebarProfileStats }) {
  const profileHref = '#profile?userUuid=' + encodeURIComponent(profile.uuid)
  const bioMarkdown = profile.bioMarkdown ?? false
  const showBiography = hasCompactBiography(profile.bio, bioMarkdown)
  const bioViewportRef = useRef<HTMLDivElement>(null)
  const bioContentRef = useRef<HTMLDivElement>(null)
  const [bioOverflowing, setBioOverflowing] = useState(false)

  useEffect(() => {
    if (!showBiography) {
      setBioOverflowing(false)
      return
    }
    const viewport = bioViewportRef.current
    const content = bioContentRef.current
    if (!viewport || !content) return

    const updateOverflow = () => {
      const overflowing = content.scrollHeight > viewport.clientHeight + 1 || viewport.scrollHeight > viewport.clientHeight + 1
      setBioOverflowing((current) => (current === overflowing ? current : overflowing))
    }

    updateOverflow()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(updateOverflow)
    observer.observe(viewport)
    observer.observe(content)
    return () => observer.disconnect()
  }, [showBiography, profile.bio, bioMarkdown])

  return (
    <section className="overflow-hidden rounded-lg border border-line bg-surface">
      <ProfileCover image={profile.backgroundImage} size="compact" />
      <div className="px-3.5 pb-3.5">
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
              <span className="truncate text-[11px] leading-4 text-muted">{formatMainlandLocation(profile.location.code)}</span>
            )}
          </div>
        </a>
        <ProfileStatsRow stats={stats} profileHref={profileHref} className="mt-1.5" />
        {showBiography && (
          <div
            ref={bioViewportRef}
            className="relative mt-2.5 max-h-[clamp(160px,28dvh,260px)] overflow-hidden"
            data-bio-truncated={bioOverflowing ? 'true' : undefined}
          >
            <div ref={bioContentRef}>
              <ProfileBiography biography={profile.bio} markdown={bioMarkdown} compact />
            </div>
            {bioOverflowing && (
              <a
                href={profileHref}
                title={`查看${profile.name}的完整简介`}
                className="absolute inset-x-0 bottom-0 h-8 bg-gradient-to-t from-surface via-surface/85 to-transparent focus-visible:outline-2 focus-visible:outline-signal"
              />
            )}
          </div>
        )}
      </div>
    </section>
  )
}
