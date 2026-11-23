import { describe, expect, test } from 'bun:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { getActionReferences } from '../../../entities/action/lib/references.ts'
import { AgreementResponseList } from './AgreementResponseList.tsx'

const source = {
  uuid: 'source', id: 'source', graphUuid: 'graph', number: 1, authorUuid: 'jo', title: '来源行动',
  agreementMarkdown: '请记录食材状态。\n\n![约定配图](/agreement.jpg)',
  images: [{ url: '/source-action.jpg', alt: '来源行动附图' }], createdAt: '2026-10-01T12:00:00+08:00',
}
const inherited = { ...source, uuid: 'inherited', id: 'inherited', number: 2, authorUuid: 'lin', parentUuid: 'source', agreementMarkdown: undefined }
const response = {
  ...source, uuid: 'response', id: 'response', number: 3, authorUuid: 'miao', parentUuid: 'inherited',
  agreementMarkdown: '后续约定\n\n![后续附图](/downstream.jpg)',
  images: [{ url: '/response-action.jpg', alt: '本次行动附图' }],
  referenceAgreements: [{ sourceUuid: 'inherited', complies: true }],
}
const render = (nodes) => renderToStaticMarkup(createElement(AgreementResponseList, {
  references: getActionReferences(nodes), users: [], active: true, onExplore() {},
}))

describe('agreement preview provenance', () => {
  test('uses the satisfied inherited agreement images, never action attachments or downstream images', () => {
    const html = render([source, inherited, response])
    expect(html).toContain('src="/agreement.jpg"')
    expect(html).not.toContain('src="/source-action.jpg"')
    expect(html).not.toContain('src="/response-action.jpg"')
    expect(html).not.toContain('src="/downstream.jpg"')
  })

  test('shows how many expressions the reply thread contains', () => {
    const html = render([
      { ...source, expressionMarkdown: '起点的表达' },
      { ...inherited, expressionMarkdown: '第一次回复' },
      { ...response, expressionMarkdown: '第二次回复' },
    ])
    expect(html).toContain('title="当前表达回复串包含 3 条表达"')
  })

  test('only lists responses that satisfy the source agreement', () => {
    const unsatisfied = { ...response, uuid: 'unsatisfied', referenceAgreements: [{ sourceUuid: 'inherited', complies: false, exceptionReason: '没有做到' }] }
    const html = render([source, inherited, unsatisfied])
    expect(html).toContain('暂无数据')
    expect(html).not.toContain('后续约定')
  })

  test('does not use action attachments when the source agreement has no embedded images', () => {
    const html = render([{ ...source, agreementMarkdown: '记录实际用时' }, inherited, response])
    expect(html).not.toContain('<img ')
    expect(html).not.toContain('查看图片：')
  })
})
