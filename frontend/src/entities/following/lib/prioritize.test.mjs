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

import { prioritizeUnreadNewestFirst } from './prioritize.ts'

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
})
