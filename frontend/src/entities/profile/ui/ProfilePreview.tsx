import type { ReactNode } from 'react'
import { ChevronRight } from 'lucide-react'
import { Popover } from 'radix-ui'
import type { UserProfile } from '../model/types'
import { Avatar } from '../../../shared/ui/Avatar'
import { GenderMark } from '../../../shared/ui/profile/GenderMark'
import { ProfileBiography } from './ProfileBiography'
import { hasCompactBiography } from '../lib/biography'
import { ProfileCover } from './ProfileCover'
import { formatMainlandLocation } from '../model/mainland-regions'

type ProfilePreviewProps = {
  profile?: UserProfile
  userUuid: string
  href?: string
  className?: string
  children: ReactNode
}

/** Opens a public profile preview before navigating through its avatar or name. */
export function ProfilePreview({ profile, userUuid, href, className = '', children }: ProfilePreviewProps) {
  const name = profile?.name ?? userUuid
  return (
    <Popover.Root>
      <Popover.Trigger asChild>
        <button type="button" className={`cursor-pointer border-0 bg-transparent p-0 text-left ${className}`} title={`查看${name}的资料`}>
          {children}
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content className="pointer-events-auto z-[90] max-h-[calc(100dvh-24px)] w-72 max-w-[calc(100vw-24px)] overflow-y-auto overscroll-contain rounded-lg border border-line bg-surface text-ink shadow-app outline-none" sideOffset={8} collisionPadding={12} align="start">
          <ProfilePreviewCard profile={profile} userUuid={userUuid} href={href} />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  )
}

/** Public-only card content; account email stays in the signed-in sidebar card. */
export function ProfilePreviewCard({ profile, userUuid, href }: Pick<ProfilePreviewProps, 'profile' | 'userUuid' | 'href'>) {
  const name = profile?.name ?? userUuid
  const profileHref = href ?? '#profile?userUuid=' + encodeURIComponent(userUuid)
  const bioMarkdown = profile?.bioMarkdown ?? false
  const showBiography = profile ? hasCompactBiography(profile.bio, bioMarkdown) : false

  return (
    <section className="overflow-hidden">
      <ProfileCover image={profile?.backgroundImage} size="sidebar" />
      <div className="px-4 pb-4">
        <Popover.Close asChild>
          <a
            href={profileHref}
            title={`查看${name}的主页`}
            className="group block rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal"
          >
            <div className="flex items-end justify-between gap-2">
              <span className="relative -mt-6 inline-flex rounded-full border-[3px] border-surface bg-surface">
                <Avatar profile={profile} label={name} size="profile" shape="circle" />
              </span>
              <span className="mb-0.5 inline-flex items-center gap-0.5 text-[11px] font-medium text-muted/70 transition-colors group-hover:text-signal">
                主页
                <ChevronRight size={13} strokeWidth={2} className="transition-transform group-hover:translate-x-0.5" />
              </span>
            </div>
            <div className="mt-2 grid min-w-0 gap-0.5">
              <span className="flex min-w-0 items-center gap-1.5 text-base font-semibold text-ink transition-colors group-hover:text-signal">
                <span className="min-w-0 truncate">{name}</span>
                {profile && (
                  <span className="shrink-0">
                    <GenderMark gender={profile.gender} />
                  </span>
                )}
              </span>
              {profile?.location && (
                <span className="truncate text-xs leading-4 text-muted">{formatMainlandLocation(profile.location.code)}</span>
              )}
            </div>
          </a>
        </Popover.Close>
        {showBiography && profile && (
          <div className="mt-2.5">
            <ProfileBiography biography={profile.bio} markdown={bioMarkdown} compact />
          </div>
        )}
      </div>
    </section>
  )
}
