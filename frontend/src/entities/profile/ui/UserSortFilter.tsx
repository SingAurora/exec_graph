import type { DiscoveryUserSort } from '../api/profiles'
import { Select } from '../../../shared/ui/select/Select'

const selectHeights = {
  standard: '!h-9',
  wide: '!h-10',
} as const

type Props = {
  value: DiscoveryUserSort
  onChange: (next: DiscoveryUserSort) => void
  size?: keyof typeof selectHeights
}

const options = [
  { value: 'citations', label: '最多引用' },
  { value: 'recent', label: '近期活跃' },
  { value: 'latest', label: '最新加入' },
]

/** 发现页用户列表的排序下拉选择：突出高被引用用户、近期活跃用户或最新加入用户。 */
export function UserSortFilter({ value, onChange, size = 'standard' }: Props) {
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5 text-xs text-muted">
      排序
      <Select
        label="用户排序"
        value={value}
        options={options}
        onValueChange={(next) => onChange(next as DiscoveryUserSort)}
        className={`${selectHeights[size]} !min-w-[104px] !rounded-md !border !border-line !bg-surface !px-2.5`}
      />
    </span>
  )
}
