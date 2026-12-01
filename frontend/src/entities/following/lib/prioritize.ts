/** 关注列表最多 20 条：未读优先，未读不足时用已读补满。 */
export function prioritizeUnread<T>(items: T[], isUnread: (item: T) => boolean, limit = 20): T[] {
  const unread = items.filter(isUnread)
  const read = items.filter((item) => !isUnread(item))
  return [...unread, ...read].slice(0, limit)
}

/** 未读在前、已读在后；两部分内部都按时间从新到旧，最多保留 limit 条。 */
export function prioritizeUnreadNewestFirst<T>(items: T[], isUnread: (item: T) => boolean, timestamp: (item: T) => number, limit = 20): T[] {
  return prioritizeUnread([...items].sort((a, b) => timestamp(b) - timestamp(a)), isUnread, limit)
}

/** 保持刚标为已读但暂留于当前视图的条目位置不变，切换栏目或离开后才沉入已读区。 */
export function prioritizeUnreadWithRetained<T>(
  items: T[],
  isUnread: (item: T) => boolean,
  isRetained: (item: T) => boolean,
  timestamp: (item: T) => number,
  limit = 20,
): T[] {
  return prioritizeUnreadNewestFirst(items, (item) => isUnread(item) || isRetained(item), timestamp, limit)
}
