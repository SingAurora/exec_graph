import { CircleHelp, X } from 'lucide-react'
import { useId } from 'react'
import { Popover } from 'radix-ui'
import { HELP_CONTENT, type HelpContext, type HelpKey } from './help-content'

type HelpPopoverProps = { name: HelpKey; context?: HelpContext }

/** Click-to-open contextual help with keyboard dismissal and focus restoration. */
export function HelpPopover({ name, context }: HelpPopoverProps) {
  const titleId = useId()
  const entry = HELP_CONTENT[name]
  const content = typeof entry.content === 'function' ? entry.content(context) : entry.content
  return (
    <Popover.Root>
      <Popover.Trigger asChild>
        <button className="inline-flex size-8 shrink-0 items-center justify-center rounded border-0 bg-transparent p-0 text-muted hover:bg-soft hover:text-signal focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal" type="button" title={`${entry.title}帮助`}>
          <CircleHelp size={14} />
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content className="z-[90] max-h-[calc(100dvh-32px)] w-[300px] max-w-[calc(100vw-24px)] overflow-y-auto rounded-lg border border-line bg-surface p-4 text-ink shadow-app outline-none" sideOffset={8} collisionPadding={12}>
          <div className="mb-3 flex items-center justify-between gap-3">
            <h4 id={titleId} className="text-xs font-semibold">{entry.title}</h4>
            <Popover.Close asChild>
              <button className="inline-flex size-8 shrink-0 items-center justify-center rounded border-0 bg-transparent p-0 text-muted hover:bg-soft hover:text-ink focus-visible:outline-2 focus-visible:outline-signal" type="button" title="关闭帮助"><X size={14} /></button>
            </Popover.Close>
          </div>
          <div className="space-y-3 text-xs leading-[1.9] text-copy">{content}</div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  )
}
