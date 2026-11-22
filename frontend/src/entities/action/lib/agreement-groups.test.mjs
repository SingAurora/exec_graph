import { describe, expect, test } from 'bun:test'
import { agreementKey, groupExpressionsByAgreement } from './agreement-groups.ts'

const expression = (uuid, agreement, author = 'a', createdAt = '2026-11-20T10:00:00+08:00') => ({
  uuid, graphUuid: 'g', number: 1, authorUuid: author, agreementMarkdown: agreement, createdAt,
  title: uuid, markdown: '', images: [],
})

describe('agreement expression groups', () => {
  test('groups identical agreements and skips expressions without an agreement', () => {
    const groups = groupExpressionsByAgreement([
      expression('a', '  同版本、同难度  ', 'a', '2026-11-20T10:00:00+08:00'),
      expression('b', '同版本、同难度', 'b', '2026-11-21T10:00:00+08:00'),
      expression('c', ''),
    ])
    expect(groups).toHaveLength(1)
    expect(groups[0].expressions.map((item) => item.uuid)).toEqual(['a', 'b'])
    expect(groups[0].participantUuids).toEqual(['a', 'b'])
    expect(groups[0].latestAt).toBe('2026-11-21T10:00:00+08:00')
  })

  test('normalizes line endings and horizontal whitespace for grouping', () => {
    expect(agreementKey('a\r\nb  c')).toBe('a\nb c')
  })
})
