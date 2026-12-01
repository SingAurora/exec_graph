import { describe, expect, test } from 'bun:test'
import { prioritizeUnread } from './prioritize.ts'

const item = (id, unread) => ({ id, unread })
const unread = (value) => value.unread

describe('following unread prioritization', () => {
  test('keeps at most twenty items and puts unread first', () => {
    const items = [...Array.from({ length: 25 }, (_, i) => item(`read-${i}`, false)), ...Array.from({ length: 25 }, (_, i) => item(`unread-${i}`, true))]
    const result = prioritizeUnread(items, unread)
    expect(result).toHaveLength(20)
    expect(result.every((value) => value.unread)).toBe(true)
    expect(result.map((value) => value.id)).toEqual(Array.from({ length: 20 }, (_, i) => `unread-${i}`))
  })

  test('fills with read items when unread is insufficient', () => {
    const items = [...Array.from({ length: 5 }, (_, i) => item(`unread-${i}`, true)), ...Array.from({ length: 25 }, (_, i) => item(`read-${i}`, false))]
    const result = prioritizeUnread(items, unread)
    expect(result).toHaveLength(20)
    expect(result.slice(0, 5).every((value) => value.unread)).toBe(true)
    expect(result.slice(5).every((value) => !value.unread)).toBe(true)
  })

  test('keeps all read items when there are fewer than twenty', () => {
    const items = Array.from({ length: 12 }, (_, i) => item(`read-${i}`, false))
    expect(prioritizeUnread(items, unread)).toEqual(items)
  })
})

import { prioritizeUnreadNewestFirst, prioritizeUnreadWithRetained } from './prioritize.ts'

describe('following newest-first prioritization', () => {
  const dated = (id, unread, createdAt) => ({ id, unread, createdAt })
  const time = (value) => Date.parse(value.createdAt)

  test('sorts unread and read groups newest first', () => {
    const items = [
      dated('read-old', false, '2026-10-01T00:00:00+08:00'),
      dated('unread-old', true, '2026-10-02T00:00:00+08:00'),
      dated('read-new', false, '2026-10-03T00:00:00+08:00'),
      dated('unread-new', true, '2026-10-04T00:00:00+08:00'),
    ]
    expect(prioritizeUnreadNewestFirst(items, (item) => item.unread, time).map((item) => item.id)).toEqual([
      'unread-new', 'unread-old', 'read-new', 'read-old',
    ])
  })

  test('drops oldest read first and oldest unread last when over twenty', () => {
    const items = [
      ...Array.from({ length: 18 }, (_, i) => dated(`read-${i}`, false, `2026-10-01T00:${String(i).padStart(2, '0')}:00+08:00`)),
      ...Array.from({ length: 8 }, (_, i) => dated(`unread-${i}`, true, `2026-10-02T00:${String(i).padStart(2, '0')}:00+08:00`)),
    ]
    const result = prioritizeUnreadNewestFirst(items, (item) => item.unread, time)
    expect(result).toHaveLength(20)
    expect(result.slice(0, 8).map((item) => item.id)).toEqual(['unread-7', 'unread-6', 'unread-5', 'unread-4', 'unread-3', 'unread-2', 'unread-1', 'unread-0'])
    expect(result.slice(8)).toHaveLength(12)
    expect(result.some((item) => item.id === 'read-0')).toBe(false)
  })

  test('keeps fewer than twenty items untouched in newest order', () => {
    const items = [dated('a', false, '2026-10-01T00:00:00+08:00'), dated('b', false, '2026-10-02T00:00:00+08:00')]
    expect(prioritizeUnreadNewestFirst(items, (item) => item.unread, time).map((item) => item.id)).toEqual(['b', 'a'])
  })

  test('retains newly read items in place until retained set is cleared', () => {
    const items = [
      dated('read-new', false, '2026-10-05T00:00:00+08:00'),
      dated('unread-1', true, '2026-10-02T00:00:00+08:00'),
      dated('unread-2', true, '2026-10-04T00:00:00+08:00'),
      ...Array.from({ length: 19 }, (_, i) => dated(`read-${i}`, false, `2026-10-01T00:${String(i).padStart(2, '0')}:00+08:00`)),
    ]
    const initial = prioritizeUnreadWithRetained(items, (item) => item.unread, () => false, time)
    expect(initial).toHaveLength(20)
    expect(initial.slice(0, 3).map((item) => item.id)).toEqual(['unread-2', 'unread-1', 'read-new'])

    // 模拟将 unread-2 标为已读并暂留于当前视图：顺序和 20 条上限截断应完全保持不变
    const afterMarkRead = items.map((item) => item.id === 'unread-2' ? { ...item, unread: false } : item)
    const retained = prioritizeUnreadWithRetained(
      afterMarkRead,
      (item) => item.unread,
      (item) => item.id === 'unread-2',
      time,
    )
    expect(retained.map((item) => item.id)).toEqual(initial.map((item) => item.id))

    // 清空暂留集合后，unread-2 沉入剩余未读项 unread-1 之后并按时间从新到旧排列
    const settled = prioritizeUnreadWithRetained(afterMarkRead, (item) => item.unread, () => false, time)
    expect(settled.slice(0, 3).map((item) => item.id)).toEqual(['unread-1', 'read-new', 'unread-2'])
  })
})
