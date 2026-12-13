import { Footprints, Lightbulb, Target, Waypoints } from 'lucide-react'
import type { PersonalActionView } from '../../entities/personal-action/model/types'
import type { PersonalActionSort } from '../../entities/personal-action/ui/ActionSortFilter'
import type { ProblemFeedSort, ProblemView } from '../../entities/problem/model/types'

export type ActivityTab = 'home' | 'expressions' | 'problems' | 'actions' | 'graphs'
export type ActivityDetailTab = Exclude<ActivityTab, 'home'>
export type SearchableDetailTab = ActivityDetailTab

export const detailTabs: Array<{ value: ActivityDetailTab; label: string; icon: typeof Lightbulb }> = [
  { value: 'expressions', label: '观点', icon: Lightbulb },
  { value: 'problems', label: '问题', icon: Target },
  { value: 'actions', label: '行动', icon: Footprints },
  { value: 'graphs', label: '引文图', icon: Waypoints },
]

export const searchConfigs: Record<SearchableDetailTab, { label: string; placeholder: string; unit: string }> = {
  expressions: { label: '观点', placeholder: '搜索观点标题或正文', unit: '条' },
  problems: { label: '问题', placeholder: '搜索问题标题或规则', unit: '个' },
  actions: { label: '行动', placeholder: '搜索行动标题或正文', unit: '条' },
  graphs: { label: '引文图', placeholder: '搜索引文图名称或简介', unit: '个' },
}

export const emptySearchMap: Record<SearchableDetailTab, string> = {
  expressions: '',
  problems: '',
  actions: '',
  graphs: '',
}

export function compareProblemsLocally(a: ProblemView, b: ProblemView, sort: ProblemFeedSort): number {
  if (sort === 'answers' && b.answerCount !== a.answerCount) {
    return b.answerCount - a.answerCount
  }
  const actDiff = b.lastActivityAt.localeCompare(a.lastActivityAt)
  if (actDiff !== 0) return actDiff
  return b.uuid.localeCompare(a.uuid)
}

export function comparePersonalActionsLocally(a: PersonalActionView, b: PersonalActionView, sort: PersonalActionSort): number {
  if (sort === 'supports' && b.expressionCount !== a.expressionCount) {
    return b.expressionCount - a.expressionCount
  }
  const createdDiff = b.createdAt.localeCompare(a.createdAt)
  if (createdDiff !== 0) return createdDiff
  return b.uuid.localeCompare(a.uuid)
}
