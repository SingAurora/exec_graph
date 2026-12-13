import type { ReactNode } from 'react'
import { ExpressionSortFilter, type ExpressionSort } from '../../entities/expression/ui/ExpressionSortFilter'
import { GraphSortFilter, type GraphSort } from '../../entities/graph/ui/GraphSortFilter'
import { ActionSortFilter, type PersonalActionSort } from '../../entities/personal-action/ui/ActionSortFilter'
import type { ProblemFeedSort } from '../../entities/problem/model/types'
import { ProblemSortFilter } from '../../entities/problem/ui/ProblemSortFilter'
import { SearchInput } from '../../shared/ui/SearchInput'
import { detailTabs, searchConfigs, type ActivityDetailTab, type ActivityTab, type SearchableDetailTab } from './activityFeedModel'

type ActivityFeedNavProps = {
  detailTab: ActivityDetailTab
  showGraphsTab: boolean
  searchDraft: string
  expressionSort: ExpressionSort
  problemSort: ProblemFeedSort
  actionSort: PersonalActionSort
  graphSort: GraphSort
  actionCreateAction?: ReactNode
  graphCreateAction?: ReactNode
  onSwitchTab: (tab: ActivityTab) => void
  onSearchDraftChange: (next: string) => void
  onSearchSubmit: (tab: SearchableDetailTab, keyword: string) => void
  onExpressionSortChange: (sort: ExpressionSort) => void
  onProblemSortChange: (sort: ProblemFeedSort) => void
  onActionSortChange: (sort: PersonalActionSort) => void
  onGraphSortChange: (sort: GraphSort) => void
}

/** 个人主页「内容」二级胶囊切换栏、内联搜索框与对应排序器。 */
export function ActivityFeedNav({
  detailTab,
  showGraphsTab,
  searchDraft,
  expressionSort,
  problemSort,
  actionSort,
  graphSort,
  actionCreateAction,
  graphCreateAction,
  onSwitchTab,
  onSearchDraftChange,
  onSearchSubmit,
  onExpressionSortChange,
  onProblemSortChange,
  onActionSortChange,
  onGraphSortChange,
}: ActivityFeedNavProps) {
  const visibleDetailTabs = detailTabs.filter(({ value }) => value !== 'graphs' || showGraphsTab)
  const activeSearchConfig = searchConfigs[detailTab]

  return (
    <div className="py-2.5" data-profile-subtabs="content">
      <div className="flex min-h-9 flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {visibleDetailTabs.map(({ value, label, icon: Icon }) => {
            const isActive = detailTab === value
            return (
              <button
                key={value}
                type="button"
                data-active={isActive}
                data-profile-subtab={value}
                onClick={() => onSwitchTab(value)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium leading-4 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal ${isActive ? 'border-signal/35 bg-signal-soft text-signal' : 'border-line bg-surface text-muted hover:text-ink'}`}
              >
                <Icon size={13} />
                <span>{label}</span>
              </button>
            )
          })}
        </div>
        {detailTab === 'actions' && actionCreateAction && (
          <div className="ml-auto flex shrink-0 whitespace-nowrap">{actionCreateAction}</div>
        )}
        {detailTab === 'graphs' && graphCreateAction && (
          <div className="ml-auto flex shrink-0 whitespace-nowrap">{graphCreateAction}</div>
        )}
      </div>
      <div className="mt-2.5 flex flex-wrap items-center gap-2.5">
        <div className="min-w-0 flex-1">
          <SearchInput
            label={activeSearchConfig.label}
            placeholder={activeSearchConfig.placeholder}
            value={searchDraft}
            size="wide"
            onChange={onSearchDraftChange}
            onSubmit={() => onSearchSubmit(detailTab, searchDraft)}
            onClear={() => {
              onSearchDraftChange('')
              onSearchSubmit(detailTab, '')
            }}
          />
        </div>
        {detailTab === 'expressions' && <ExpressionSortFilter value={expressionSort} onChange={onExpressionSortChange} size="wide" />}
        {detailTab === 'problems' && <ProblemSortFilter value={problemSort} onChange={onProblemSortChange} size="wide" />}
        {detailTab === 'actions' && <ActionSortFilter value={actionSort} onChange={onActionSortChange} size="wide" />}
        {detailTab === 'graphs' && <GraphSortFilter value={graphSort} onChange={onGraphSortChange} size="wide" />}
      </div>
    </div>
  )
}
