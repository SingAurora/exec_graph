import { Select } from '../../../shared/ui/select/Select'

export type ExpressionSort = 'citations' | 'latest'

const selectHeights = {
  standard: '!h-9',
  wide: '!h-10',
} as const

type Props = {
  value: ExpressionSort
  onChange: (next: ExpressionSort) => void
  size?: keyof typeof selectHeights
}

const options = [
  { value: 'citations', label: '最多引用' },
  { value: 'latest', label: '最新发布' },
]

/** 观点列表共用的排序下拉选择：支持最多引用与最新发布。 */
export function ExpressionSortFilter({ value, onChange, size = 'standard' }: Props) {
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5 text-xs text-muted">
      排序
      <Select
        label="观点排序"
        value={value}
        options={options}
        onValueChange={(next) => onChange(next as ExpressionSort)}
        className={`${selectHeights[size]} !min-w-[104px] !rounded-md !border !border-line !bg-surface !px-2.5`}
      />
    </span>
  )
}
