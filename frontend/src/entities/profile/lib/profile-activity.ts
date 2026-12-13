import type { ActionNode } from '../../expression/model/node-types'
import { getChinaDateKey } from '../../../shared/lib/date'
import { sortActionsNewestFirst } from '../../expression/lib/expressions'

/** 用户发布的单条行动及其中国时区日历键。 */
export type ProfileActivity = {
  node: ActionNode
  date: string
}

/** 中国固定时区的日历键；跨日边界不能被浏览器或 UTC 时区改写。 */
export function getActivityDate(value: string | Date): string {
  return getChinaDateKey(value) ?? ''
}

/** 每条发布的行动按倒序生成一条时间线记录。 */
export function getProfileActivity(actions: ActionNode[], userUuid: string): ProfileActivity[] {
  return sortActionsNewestFirst(actions.filter((node) => node.authorUuid === userUuid && Number.isFinite(Date.parse(node.createdAt))))
    .map((node) => ({ node, date: getActivityDate(node.createdAt) }))
}
