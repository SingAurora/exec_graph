import { describe, expect, test } from 'bun:test'
import { filterCitations, matchesCitationPeople } from './citation-filter.ts'

const reference = {
  isCitation: true,
  stance: 'adopt',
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

  test('filterCitations filters by isCitation, stance, and people together', () => {
    const continuation = { ...reference, isCitation: false, stance: undefined }
    const doubt = {
      isCitation: true,
      stance: 'doubt',
      source: { authorUuid: 'other-id' },
      target: { authorUuid: 'target-id' },
    }
    const items = [reference, continuation, doubt]

    expect(filterCitations(items, users)).toEqual([reference, doubt])
    expect(filterCitations(items, users, { stance: 'doubt' })).toEqual([doubt])
    expect(filterCitations(items, users, { query: '乔', stance: 'adopt' })).toEqual([reference])
    expect(filterCitations(items, users, { query: '乔', stance: 'doubt' })).toEqual([])
  })
})
