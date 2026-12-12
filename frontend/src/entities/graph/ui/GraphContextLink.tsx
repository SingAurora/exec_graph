import { Waypoints } from 'lucide-react'
import type { Graph } from '../model/types'
import { GraphPreview } from './GraphPreview'

/** Opens the graph associated with a feed item and previews its card on hover. */
export function GraphContextLink({ id, title, graph, onOpen }: { id: string; title?: string; graph?: Graph; onOpen: (id: string) => void }) {
  return (
    <GraphPreview
      graph={graph}
      graphUuid={id}
      title={title}
      onOpen={onOpen}
      className="inline-flex max-w-full items-center gap-1.5 rounded-sm border-0 bg-transparent p-0 text-left text-xs leading-5 text-muted hover:text-signal focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal"
    >
      <Waypoints size={12} className="shrink-0" />
      <span className="line-clamp-1 leading-5">{title ?? graph?.title ?? '引文图'}</span>
    </GraphPreview>
  )
}
