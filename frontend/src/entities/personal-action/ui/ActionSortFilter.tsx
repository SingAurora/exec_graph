import { Select } from '../../../shared/ui/select/Select'

export type PersonalActionSort = 'supports' | 'latest'

const selectHeights = {
  standard: '!h-9',
  wide: '!h-10',
} as const

type Props = {
  value: PersonalActionSort
  onChange: (next: PersonalActionSort) => void
  size?: keyof typeof selectHeights
}

const options = [
  { value: 'supports', label: '最多支撑' },
  { value: 'latest', label: '最新记录' },
]

/** 行动列表的排序选择：支持按最多支撑观点数或最新记录时间排序。 */
export function ActionSortFilter({ value, onChange, size = 'standard' }: Props) {
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5 text-xs text-muted">
      排序
      <Select
        label="行动排序"
        value={value}
        options={options}
        onValueChange={(next) => onChange(next as PersonalActionSort)}
        className={`${selectHeights[size]} !min-w-[104px] !rounded-md !border !border-line !bg-surface !px-2.5`}
      />
    </span>
  )
}
