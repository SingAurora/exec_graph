import type { DiscoveryUserSort } from '../api/profiles'

type Props = {
  value: DiscoveryUserSort
  onChange: (next: DiscoveryUserSort) => void
}

const options: Array<{ value: DiscoveryUserSort; label: string }> = [
  { value: 'citations', label: '最多引用' },
  { value: 'recent', label: '近期活跃' },
]

/** 发现页用户列表的排序切换：突出高被引用用户或近期活跃用户。 */
export function UserSortFilter({ value, onChange }: Props) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {options.map((option) => {
        const active = value === option.value
        return (
          <button
            key={option.value}
            type="button"
            data-active={active}
            onClick={() => onChange(option.value)}
            className={`rounded-full border px-2.5 py-0.5 text-xs font-medium leading-5 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal ${active ? 'border-signal/35 bg-signal-soft text-signal' : 'border-line bg-surface text-muted hover:text-ink'}`}
          >
            {option.label}
          </button>
        )
      })}
    </div>
  )
}
