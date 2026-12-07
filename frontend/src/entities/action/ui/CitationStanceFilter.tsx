import type { CitationStance } from '../model/types'
import { Select } from '../../../shared/ui/select/Select'

const selectHeights = {
  standard: '!h-9',
  wide: '!h-10',
} as const

type Props = {
  value: CitationStance | ''
  onChange: (next: CitationStance | '') => void
  size?: keyof typeof selectHeights
}

const options = [
  { value: 'all', label: '全部' },
  { value: 'adopt', label: '认可' },
  { value: 'doubt', label: '质疑' },
  { value: 'reject', label: '反对' },
]

/** 引用列表共用的态度下拉筛选。 */
export function CitationStanceFilter({ value, onChange, size = 'standard' }: Props) {
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-muted">
      态度
      <Select
        label="引用态度"
        value={value || 'all'}
        options={options}
        onValueChange={(next) => onChange(next === 'all' ? '' : next as CitationStance)}
        className={`${selectHeights[size]} !min-w-[80px] !rounded-md !border !border-line !bg-surface !px-2.5`}
      />
    </span>
  )
}
