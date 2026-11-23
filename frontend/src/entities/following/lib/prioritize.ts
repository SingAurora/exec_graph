/** 关注列表最多 20 条：未读优先，未读不足时用已读补满。 */
export function prioritizeUnread<T>(items: T[], isUnread: (item: T) => boolean, limit = 20): T[] {
  const unread = items.filter(isUnread)
  const read = items.filter((item) => !isUnread(item))
  return [...unread, ...read].slice(0, limit)
}
