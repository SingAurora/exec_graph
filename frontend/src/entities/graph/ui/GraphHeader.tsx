import type { ReactNode } from 'react'
import type { Graph } from '../model/types'
import { defaultGraphBackground } from '../lib/appearance'
import { GraphAvatar } from './GraphAvatar'

/** Graph identity on an acrylic footer over a full-card cover, or a compact single-row bar in explore mode. */
export function GraphHeader({ graph, participantCount, expressionCount, actions, compact = false }: { graph: Graph; participantCount: number; expressionCount: number; actions?: ReactNode; compact?: boolean }) {
  if (compact) {
    return (
      <header className="flex min-h-[52px] shrink-0 items-center gap-3 border-b border-line pb-3">
        <GraphAvatar graph={graph} size="compact" />
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-base font-semibold leading-6 tracking-[-.02em] text-ink">{graph.title}</h2>
          <dl className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs leading-4 text-muted">
            <div className="inline-flex items-baseline gap-1"><dd className="font-semibold tabular-nums text-ink">{participantCount}</dd><dt>人参与</dt></div>
            <div className="inline-flex items-baseline gap-1"><dd className="font-semibold tabular-nums text-ink">{expressionCount}</dd><dt>条表达</dt></div>
          </dl>
        </div>
        {actions && <div className="ml-auto flex-none pl-2">{actions}</div>}
      </header>
    )
  }
  return (
    <header className="relative isolate flex min-h-[240px] items-end overflow-hidden rounded-lg border border-line bg-soft">
      <div className="absolute inset-0 bg-cover bg-center dark:brightness-90" style={{ backgroundImage: `url("${graph.backgroundImage?.trim() || defaultGraphBackground}")` }} />
      <div className="relative flex w-full min-w-0 items-center gap-2.5 border-t border-none bg-white/30 px-6 py-4 backdrop-blur-sm backdrop-saturate-150 dark:border-none dark:bg-black/30">
        <span className="inline-flex flex-none rounded-xl ring-1 ring-white/60 dark:ring-white/20"><GraphAvatar graph={graph} size="card" /></span>
        <div className="min-w-0 flex-1">
          <h2 className="break-words text-lg font-semibold leading-[1.35] tracking-[-.025em] text-ink">{graph.title}</h2>
          <dl className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs leading-4 text-copy">
            <div className="inline-flex items-baseline gap-1"><dd className="font-semibold tabular-nums text-ink">{participantCount}</dd><dt>人参与</dt></div>
            <div className="inline-flex items-baseline gap-1"><dd className="font-semibold tabular-nums text-ink">{expressionCount}</dd><dt>条表达</dt></div>
          </dl>
        </div>
        {actions && <div className="ml-auto flex-none pl-4">{actions}</div>}
      </div>
    </header>
  )
}
