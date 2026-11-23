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
