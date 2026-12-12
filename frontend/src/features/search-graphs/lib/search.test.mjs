import { describe, expect, test } from 'bun:test'
import { searchPublicGraphs } from './search.ts'

const graph = (id, extra = {}) => ({ uuid: id, id, ownerUuid: 'jo', title: '生活练习', description: '真实记录', createdAt: '2026-10-01T12:00:00+08:00', ...extra })
const action = (id, graphUuid, createdAt) => ({ uuid: id, id, graphUuid, number: 1, authorUuid: 'jo', title: '行动', markdown: '实际完成', images: [], conversation: [], createdAt })

describe('public graph search', () => {
  test('matches names or introductions literally and ignores case and surrounding whitespace', () => {
    const graphs = [graph('one', { title: 'RPG 日记' }), graph('two', { description: 'RPG 通关后的想法' }), graph('three')]
    expect(searchPublicGraphs(graphs, [], ' rPg ').map(({ graph }) => graph.uuid)).toEqual(['one', 'two'])
    expect(searchPublicGraphs(graphs, [], '真实 RPG').map(({ graph }) => graph.uuid)).toEqual(['one'])
    expect(searchPublicGraphs(graphs, [], '生活 RPG').map(({ graph }) => graph.uuid)).toEqual(['two'])
    expect(searchPublicGraphs(graphs, [], '[.*]')).toEqual([])
    expect(searchPublicGraphs(graphs, [], '不存在')).toEqual([])
    expect(searchPublicGraphs(graphs, [], '  ')).toEqual([])
  })

  test('finds graphs without actions and sorts by actual activity or creation, never metadata updates', () => {
    const graphs = [graph('old', { updatedAt: '2027-01-01T00:00:00Z' }), graph('empty', { createdAt: '2026-10-03T12:00:00+08:00' }), graph('active', { problemCount: 2 })]
    const actions = [action('a', 'old', '2026-10-02T12:00:00+08:00'), action('b', 'active', '2026-10-04T12:00:00+08:00'), action('c', 'removed', '2026-10-05T12:00:00+08:00')]
    const results = searchPublicGraphs(graphs, actions, '生活')
    expect(results.map(({ graph }) => graph.uuid)).toEqual(['active', 'empty', 'old'])
    expect(results[1].participantCount).toBe(0)
    expect(results[1].problemCount).toBe(0)
    expect(results[0].problemCount).toBe(2)
    expect(graphs.map(({ id }) => id)).toEqual(['old', 'empty', 'active'])
  })
})
