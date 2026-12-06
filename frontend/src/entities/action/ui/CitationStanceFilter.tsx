import type { CitationStance } from '../model/types'
import { Select } from '../../../shared/ui/select/Select'

type Props = {
  value: CitationStance | ''
  onChange: (next: CitationStance | '') => void
}

const options = [
  { value: 'all', label: '全部态度' },
  { value: 'adopt', label: '认可' },
  { value: 'doubt', label: '质疑' },
  { value: 'reject', label: '反对' },
]

/** 引用列表共用的态度下拉筛选。 */
export function CitationStanceFilter({ value, onChange }: Props) {
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-muted">
      态度
      <Select
        label="引用态度"
        value={value || 'all'}
        options={options}
        onValueChange={(next) => onChange(next === 'all' ? '' : next as CitationStance)}
        className="!h-9 !min-w-[104px] !rounded-md !border !border-line !bg-surface !px-2.5"
      />
    </span>
  )
}
