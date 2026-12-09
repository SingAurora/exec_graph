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
  { value: 'recent', label: '最近演进' },
  { value: 'answers', label: '回答最多' },
  { value: 'latest', label: '最新发起' },
]

/** 发现页问题列表的排序选择：支持按最近演进、回答数量或最新发起筛选。 */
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
