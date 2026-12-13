import { AlertCircle, CheckCircle2 } from 'lucide-react'
import { HoverCard } from 'radix-ui'
import type { ComposerBlockerTargetTab, PublishBlocker } from '../lib/publishReadiness'

type ListProps = {
  blockers: PublishBlocker[]
  onSelectTab?: (tab: ComposerBlockerTargetTab) => void
}

/** 发布前置条件缺项清单：供 HoverCard 悬浮展示与独立单测复用。 */
export function PublishReadinessList({ blockers, onSelectTab }: ListProps) {
  return (
    <div className="grid gap-2.5" data-publish-readiness-list>
      <p className="text-xs font-semibold text-ink">
        发布前还需完成（{blockers.length}）
      </p>
      <ul className="grid gap-2.5">
        {blockers.map((blocker) => (
          <li key={blocker.key} className="flex items-start gap-2 text-xs leading-5">
            <span className="mt-[7px] size-1.5 shrink-0 rounded-full bg-warning" />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-medium text-ink">{blocker.label}</span>
                {onSelectTab && (
                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onSelectTab(blocker.targetTab)}
                      className="cursor-pointer border-0 bg-transparent p-0 text-[11px] font-medium text-signal hover:underline"
                    >
                      {blocker.actionLabel}
                    </button>
                    {blocker.secondaryTab && blocker.secondaryLabel && (
                      <button
                        type="button"
                        onClick={() => onSelectTab(blocker.secondaryTab!)}
                        className="cursor-pointer border-0 bg-transparent p-0 text-[11px] text-muted hover:text-ink hover:underline"
                      >
                        {blocker.secondaryLabel}
                      </button>
                    )}
                  </div>
                )}
              </div>
              <p className="mt-0.5 text-[11px] leading-5 text-muted">{blocker.detail}</p>
            </div>
          </li>
        ))}
      </ul>
    </div>
  )
}

type IndicatorProps = {
  blockers: PublishBlocker[]
  onSelectTab: (tab: ComposerBlockerTargetTab) => void
}

/** Tab 栏最右侧发布条件状态：未就绪时展示「不满足发布条件」并支持悬浮查看缺项，就绪时展示「可发布」。 */
export function PublishReadinessIndicator({ blockers, onSelectTab }: IndicatorProps) {
  if (blockers.length === 0) {
    return (
      <span
        data-publish-readiness="ready"
        className="inline-flex shrink-0 items-center gap-1.5 py-1 text-[11px] font-medium text-adopt"
      >
        <CheckCircle2 size={12} className="shrink-0" />
        可发布
      </span>
    )
  }

  return (
    <HoverCard.Root openDelay={80} closeDelay={150}>
      <HoverCard.Trigger asChild>
        <button
          type="button"
          data-publish-readiness="blocked"
          className="inline-flex shrink-0 cursor-default items-center gap-1.5 rounded-full border border-warning/35 bg-warning/8 px-2.5 py-1 text-[11px] font-medium text-warning transition-colors hover:border-warning/55 hover:bg-warning/12 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal"
        >
          <AlertCircle size={12} className="shrink-0" />
          不满足发布条件
        </button>
      </HoverCard.Trigger>
      <HoverCard.Portal>
        <HoverCard.Content
          side="bottom"
          align="end"
          sideOffset={8}
          collisionPadding={12}
          className="z-[90] w-[320px] max-w-[calc(100vw-24px)] rounded-xl border border-line bg-surface/98 p-3.5 text-ink shadow-app backdrop-blur-sm outline-none"
        >
          <PublishReadinessList blockers={blockers} onSelectTab={onSelectTab} />
        </HoverCard.Content>
      </HoverCard.Portal>
    </HoverCard.Root>
  )
}
