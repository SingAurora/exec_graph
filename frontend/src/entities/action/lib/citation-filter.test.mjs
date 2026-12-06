import { describe, expect, test } from 'bun:test'
import { matchesCitationPeople } from './citation-filter.ts'

const reference = {
  source: { authorUuid: 'source-id', author: { name: '乔' } },
  target: { authorUuid: 'target-id', author: { name: '喵酱不熬夜' } },
}
const users = [{ uuid: 'source-id', name: '乔' }, { uuid: 'target-id', name: '喵酱不熬夜' }]

describe('citation person filter', () => {
  test('matches either side of the citation', () => {
    expect(matchesCitationPeople(reference, users, '乔')).toBe(true)
    expect(matchesCitationPeople(reference, users, '喵酱')).toBe(true)
  })

  test('is case-insensitive and trims the keyword', () => {
    expect(matchesCitationPeople(reference, users, '  QIAO  ')).toBe(false)
    expect(matchesCitationPeople({ ...reference, source: { ...reference.source, author: { name: 'Alice' } } }, users, ' alice ')).toBe(true)
  })

  test('keeps all citations for an empty keyword', () => {
    expect(matchesCitationPeople(reference, users, '   ')).toBe(true)
  })
})
