import { useState } from 'react'
import type { Graph } from '../model/types'
import { resolveBackendUrl } from '../../../shared/api/backend-origin'
import { getAvatarLabel } from '../../../shared/lib/avatar'

const avatarSizes = {
  inline: 'size-7 rounded-lg text-xs',
  compact: 'size-9 rounded-md text-sm',
  small: 'size-10 rounded-md text-base',
  large: 'size-14 rounded-[16px] text-xl',
  card: 'size-12 rounded-xl text-lg',
  header: 'size-[72px] rounded-[16px] text-2xl',
  settings: 'size-16 rounded-[14px] text-xl',
}

/** Graph identity with a title initial whenever no usable custom avatar is set. */
export function GraphAvatar({ graph, size = 'small' }: { graph: Pick<Graph, 'title' | 'avatar'>; size?: keyof typeof avatarSizes }) {
  const [failedImage, setFailedImage] = useState<string>()
  const rawImage = graph.avatar?.trim()
  const image = rawImage ? resolveBackendUrl(rawImage) : ''
  return (
    <span className={`inline-grid flex-none place-items-center overflow-hidden bg-avatar-bg font-bold text-avatar-fg ${avatarSizes[size]}`}>
      {image && failedImage !== image ? <img className="size-full object-cover" src={image} alt="" onError={() => setFailedImage(image)} /> : getAvatarLabel(graph.title, '图')}
    </span>
  )
}
