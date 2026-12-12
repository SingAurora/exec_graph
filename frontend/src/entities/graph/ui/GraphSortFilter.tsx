import { Select } from '../../../shared/ui/select/Select'

export type GraphSort = 'participants' | 'activity' | 'created' | 'name'

const selectHeights = {
  standard: '!h-9',
  wide: '!h-10',
} as const

type Props = {
  value: GraphSort
  onChange: (next: GraphSort) => void
  size?: keyof typeof selectHeights
}

const options = [
  { value: 'participants', label: '参与最多' },
  { value: 'activity', label: '最近活跃' },
  { value: 'created', label: '最新创建' },
  { value: 'name', label: '按名称' },
]

/** 发现页引文图列表的排序选择：支持按参与人数、最近活跃、最新创建或名称排序。 */
export function GraphSortFilter({ value, onChange, size = 'standard' }: Props) {
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5 text-xs text-muted">
      排序
      <Select
        label="引文图排序"
        value={value}
        options={options}
        onValueChange={(next) => onChange(next as GraphSort)}
        className={`${selectHeights[size]} !min-w-[104px] !rounded-md !border !border-line !bg-surface !px-2.5`}
      />
    </span>
  )
}
