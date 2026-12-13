import type { ProblemFeedSort } from '../model/types'
import { Select } from '../../../shared/ui/select/Select'

const selectHeights = {
  standard: '!h-9',
  wide: '!h-10',
} as const

type Props = {
  value: ProblemFeedSort
  onChange: (next: ProblemFeedSort) => void
  size?: keyof typeof selectHeights
}

const options = [
  { value: 'answers', label: '最多回答' },
  { value: 'recent', label: '最新演进' },
]

/** 问题列表的排序选择：支持按最多回答或最新演进排序。 */
export function ProblemSortFilter({ value, onChange, size = 'standard' }: Props) {
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5 text-xs text-muted">
      排序
      <Select
        label="问题排序"
        value={value}
        options={options}
        onValueChange={(next) => onChange(next as ProblemFeedSort)}
        className={`${selectHeights[size]} !min-w-[104px] !rounded-md !border !border-line !bg-surface !px-2.5`}
      />
    </span>
  )
}
