import type { CitationStance } from '../model/types'

type Props = {
  value: CitationStance | ''
  onChange: (next: CitationStance | '') => void
}

const options: Array<{ value: CitationStance | ''; label: string; activeClass: string }> = [
  { value: '', label: '全部', activeClass: 'border-signal/35 bg-signal-soft text-signal' },
  { value: 'adopt', label: '认可', activeClass: 'border-adopt/35 bg-adopt/10 text-adopt' },
  { value: 'doubt', label: '质疑', activeClass: 'border-warning/35 bg-warning/10 text-warning' },
  { value: 'reject', label: '反对', activeClass: 'border-coral/35 bg-coral/10 text-coral' },
]

/** 引用列表及搜索共用的轻量态度筛选器；按当前选中态度高亮语义边框与文字。 */
export function CitationStanceFilter({ value, onChange }: Props) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {options.map((option) => {
        const active = value === option.value
        return (
          <button
            key={option.value || 'all'}
            type="button"
            data-active={active}
            onClick={() => onChange(option.value)}
            className={`rounded-full border px-2.5 py-0.5 text-xs font-medium leading-5 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal ${active ? option.activeClass : 'border-line bg-surface text-muted hover:text-ink'}`}
          >
            {option.label}
          </button>
        )
      })}
    </div>
  )
}
