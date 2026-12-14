import { describe, expect, it } from 'bun:test'
import { adaptCitationNetworkForGraph } from './citation-network-adapter.ts'

function makeExpression(uuid, overrides = {}) {
  return {
    uuid,
    graphUuid: 'graph-1',
    authorUuid: 'user-1',
    author: { uuid: 'user-1', name: '作者一', avatar: '' },
    title: `观点 ${uuid}`,
    markdown: `正文 ${uuid}`,
    model: 'deepseek-flash',
    evidenceCount: 0,
    citationCount: 0,
    version: 1,
    createdAt: '2026-12-14T10:00:00Z',
    updatedAt: '2026-12-14T10:00:00Z',
    ...overrides,
  }
}

describe('adaptCitationNetworkForGraph', () => {
  it('单个节点或无本图引用连线时不返回画布节点，但保留总观点数', () => {
    const result = adaptCitationNetworkForGraph(
      {
        graphUuid: 'graph-1',
        expressions: [makeExpression('e1'), makeExpression('e2')],
        citations: [
          // 跨图引用：source 不在本图 expressions 中
          {
            uuid: 'c-ext',
            graphUuid: 'graph-1',
            sourceGraphUuid: 'graph-other',
            sourceExpressionUuid: 'ext-1',
            sourceTitle: '外图观点',
            targetGraphUuid: 'graph-1',
            targetExpressionUuid: 'e2',
            stance: 'adopt',
            opinion: '跨图借鉴',
            createdAt: '2026-12-14T10:05:00Z',
          },
        ],
      },
      [],
    )
    expect(result.actions).toEqual([])
    expect(result.totalExpressionCount).toBe(2)
  })

  it('仅保留在本图内存在至少一条引用连线的节点，自动排除孤立节点', () => {
    const result = adaptCitationNetworkForGraph(
      {
        graphUuid: 'graph-1',
        expressions: [
          makeExpression('e1', { createdAt: '2026-12-14T10:00:00Z' }),
          makeExpression('e2', { createdAt: '2026-12-14T10:05:00Z' }),
          makeExpression('e3-isolated', { createdAt: '2026-12-14T10:10:00Z' }),
        ],
        citations: [
          {
            uuid: 'c1',
            graphUuid: 'graph-1',
            sourceGraphUuid: 'graph-1',
            sourceExpressionUuid: 'e1',
            sourceTitle: '观点 e1',
            targetGraphUuid: 'graph-1',
            targetExpressionUuid: 'e2',
            stance: 'adopt',
            opinion: '顺延推进',
            createdAt: '2026-12-14T10:05:00Z',
          },
        ],
      },
      [],
    )
    expect(result.actions.map((node) => node.uuid)).toEqual(['e1', 'e2'])
    expect(result.actions[1].mergedParentUuids).toEqual(['e1'])
    expect(result.totalExpressionCount).toBe(3)
  })
})
