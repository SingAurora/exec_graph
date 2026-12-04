import { useEffect, useRef, useState } from 'react'
import { ChevronRight, Footprints, MessageCircle } from 'lucide-react'
import type { UserProfile } from '../../entities/profile/model/types'
import { Avatar } from '../../shared/ui/Avatar'
import { GenderMark } from '../../shared/ui/profile/GenderMark'
import { ProfileBiography } from '../../entities/profile/ui/ProfileBiography'
import { hasCompactBiography } from '../../entities/profile/lib/biography'
import { ProfileCover } from '../../entities/profile/ui/ProfileCover'
import { formatMainlandLocation } from '../../entities/profile/model/mainland-regions'
import { Tooltip } from '../../shared/ui/tooltip/Tooltip'

/** Personal content totals, using the same definitions as the public profile. */
export type SidebarProfileStats = {
  actions: number
  expressions: number
}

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

  const categories = [
    { tab: 'expressions', label: '表达', count: stats.expressions, Icon: MessageCircle },
    { tab: 'actions', label: '行动', count: stats.actions, Icon: Footprints },
  ]

  return (
    <section className="overflow-hidden rounded-lg border border-line bg-surface">
      <ProfileCover image={profile.backgroundImage} size="compact" />
      <div className="px-3.5 pb-3">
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
        <nav className="mt-3 flex items-center gap-4 border-t border-line/60 pt-2.5 text-xs leading-5 text-muted">
          {categories.map(({ tab, label, count, Icon }) => (
            <Tooltip key={tab} content={`${count} 条${label}`}>
              <a
                className="inline-flex items-center gap-1 whitespace-nowrap rounded-sm tabular-nums transition-colors hover:text-signal focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal"
                href={profileHref + '&tab=' + tab}
                data-tooltip={`${count} 条${label}`}
              >
                <Icon size={13} strokeWidth={1.8} />
                {count}
              </a>
            </Tooltip>
          ))}
        </nav>
      </div>
    </section>
  )
}
