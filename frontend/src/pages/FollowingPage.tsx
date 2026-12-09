import type { ComponentProps } from 'react'
import { Following } from '../widgets/following/ui/Following'

/** 关注页装配话题与引用动态、用户和图目录，具体 Tab 和阅读状态由 Following 保留。 */
export function FollowingPage(props: ComponentProps<typeof Following>) {
  return (
    <Following {...props} />
  )
}
