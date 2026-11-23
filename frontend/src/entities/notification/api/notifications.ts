import { getAPI, postAPI } from '../../../shared/api/client'

export type NotificationActor = { uuid: string; name: string; avatar: string }
export type NotificationView = {
  uuid: string
  type: 'expression_published' | 'agreement_reply'
  read: boolean
  actor?: NotificationActor
  graphUuid: string
  nodeUuid: string
  expressionVersionUuid?: string
  sourceNodeUuid?: string
  title: string
  excerpt: string
  createdAt: string
}
export type NotificationPage = { items: NotificationView[]; total: number; unreadCount: number; page: number; pageSize: number }

export const notificationKeys = {
  list: (filter: 'all' | 'unread', page: number) => ['notifications', filter, page] as const,
  unread: () => ['notifications', 'unread-count'] as const,
}

export function readNotifications(filter: 'all' | 'unread', page: number, signal?: AbortSignal): Promise<NotificationPage> {
  return getAPI<NotificationPage>('/api/commands/notifications/getList', { filter, page, pageSize: 20 }, { signal })
}

export function setNotificationRead(notificationUuid: string, read: boolean): Promise<unknown> {
  return postAPI('/api/commands/notifications/set', { notificationUuid, read })
}

export function readAllNotifications(): Promise<unknown> {
  return postAPI('/api/commands/notifications/read-all', {})
}
