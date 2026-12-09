import { getAPI, postAPI } from '../../../shared/api/client'

export type NotificationActor = { uuid: string; name: string; avatar: string }
export type NotificationView = {
  uuid: string
  type: 'expression_published' | 'citation_created' | 'problem_best_replaced'
  read: boolean
  actor?: NotificationActor
  graphUuid: string
  nodeUuid: string
  expressionVersionUuid?: string
  sourceNodeUuid?: string
  problemUuid?: string
  title: string
  excerpt: string
  createdAt: string
}
export type NotificationPage = { items: NotificationView[]; total: number; unreadCount: number; unreadExpressionCount: number; unreadCitationCount: number; page: number; pageSize: number }


export function readNotifications(filter: 'all' | 'unread', page: number, signal?: AbortSignal): Promise<NotificationPage> {
  return getAPI<NotificationPage>('/api/commands/notifications/getList', { filter, page, pageSize: 20 }, { signal })
}

export function setNotificationRead(notificationUuid: string, read: boolean): Promise<unknown> {
  return postAPI('/api/commands/notifications/set', { notificationUuid, read })
}

export function readAllNotifications(type: 'expression_published' | 'citation_created' | 'problem_best_replaced'): Promise<unknown> {
  return postAPI('/api/commands/notifications/read-all', { type })
}
