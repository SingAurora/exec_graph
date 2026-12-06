export type ExpressionSort = 'recent' | 'citations'

type Props = {
  value: ExpressionSort
  onChange: (next: ExpressionSort) => void
}

const options: Array<{ value: ExpressionSort; label: string }> = [
  { value: 'citations', label: '最多引用' },
  { value: 'recent', label: '近期活跃' },
]

/** 表达列表共用的排序切换：区分最多引用与近期活跃表达。 */
export function ExpressionSortFilter({ value, onChange }: Props) {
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
