import { Info, Pin } from 'lucide-react'
import { HoverCard } from 'radix-ui'
import { CitationStanceBadge } from '../../expression/ui/CitationStanceBadge'

/** 引文图视觉图例与简短操作提示，供画布角落悬浮浮层展示。 */
export function ActionGraphLegend() {
  const itemClass = 'inline-flex items-center gap-1.5 whitespace-nowrap'
  return (
    <div className="space-y-2.5 text-xs text-muted">
      <div className="flex flex-wrap gap-x-3.5 gap-y-2 leading-4">
        <span className={itemClass}><i className="w-4 border-t-2 border-dashed border-muted" />引用观点</span>
        <span className={itemClass}><CitationStanceBadge stance="adopt" />认可</span>
        <span className={itemClass}><CitationStanceBadge stance="doubt" />质疑</span>
        <span className={itemClass}><CitationStanceBadge stance="reject" />反对</span>
        <span className={itemClass}>
          <span className="inline-flex size-4 shrink-0 items-center justify-center rounded-full border border-line bg-surface text-ink">
            <Pin size={9} strokeWidth={2.3} />
          </span>
          已钉住链路
        </span>
        <span className={itemClass}>
          <span className="inline-flex items-center gap-0.5">
            <i className="size-2 rounded-full border border-muted/70 bg-surface" />
            <i className="size-3.5 rounded-full border-[1.5px] border-signal bg-signal-soft" />
          </span>
          节点越大被引用越多
        </span>
      </div>
      <p className="border-t border-line/70 pt-2 text-[11px] leading-5 text-muted/85">
        拖拽空白处平移 · 滚轮缩放 · 点击节点看观点，悬浮连线看引用
      </p>
    </div>
  )
}

/** 画布左下角轻量图例胶囊：鼠标悬浮或键盘聚焦时向上展开图例浮层，不占用画布高度。 */
export function ActionGraphLegendHover() {
  return (
    <HoverCard.Root openDelay={100} closeDelay={150}>
      <HoverCard.Trigger asChild>
        <button
          type="button"
          data-graph-legend-trigger="true"
          title="查看节点关系图例"
          onPointerDown={(event) => event.stopPropagation()}
          className="absolute bottom-2.5 left-2.5 z-10 inline-flex h-[26px] cursor-default items-center gap-1 rounded-full border border-line/85 bg-surface/85 px-2.5 text-[11px] font-medium text-muted shadow-xs backdrop-blur-xs transition-colors hover:border-signal/40 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal"
        >
          <Info size={12} className="shrink-0" />
          图例
        </button>
      </HoverCard.Trigger>
      <HoverCard.Portal>
        <HoverCard.Content
          side="top"
          align="start"
          sideOffset={8}
          collisionPadding={12}
          className="z-[90] w-[264px] max-w-[calc(100vw-24px)] rounded-xl border border-line bg-surface/98 p-3.5 text-ink shadow-app backdrop-blur-sm outline-none"
        >
          <ActionGraphLegend />
        </HoverCard.Content>
      </HoverCard.Portal>
    </HoverCard.Root>
  )
}
