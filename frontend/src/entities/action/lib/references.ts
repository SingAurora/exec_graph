import type { ActionAgreement, ActionNode } from '../model/types'
import { getActionAgreements } from './agreements'
import { getActionParentUuids } from './graph'

/** 一条真实引用箭头的展示模型：source 是被引用节点，target 是后续回应节点。 */
export type ActionReference = {
  uuid: string
  source: ActionNode
  target: ActionNode
  /** 决定同作者实线／跨作者虚线，与当前浏览者是谁无关。 */
  sameAuthor: boolean
  /** true 表示额外合入；false 表示主要承接，不能用实虚线区分这两种来源。 */
  incorporated: boolean
  agreement: ActionAgreement
  agreementStatus: 'unrestricted' | 'satisfied' | 'exception'
  exceptionReason?: string
}

/** 从节点来源还原箭头，独立读取核对结果；有约定正文不代表本次引用已满足。 */
export function getActionReferences(actions: ActionNode[]): ActionReference[] {
  const byId = new Map(actions.map((node) => [node.uuid, node]))
  const agreements = getActionAgreements(actions)
  return actions.flatMap((target) => getActionParentUuids(target).flatMap((sourceUuid): ActionReference[] => {
    const source = byId.get(sourceUuid)
    if (!source || source.graphUuid !== target.graphUuid) return []
    const assessment = target.referenceAgreements?.find((item) => item.sourceUuid === sourceUuid)
    const agreement = source.agreementStatus !== undefined ? { markdown: source.agreementMarkdown ?? '' } : agreements.get(source.uuid)!
    // 无约定自动通过；有约定但无法证明满足即为不满足。
    const agreementStatus = !agreement.markdown.trim() ? 'unrestricted'
      : !assessment || !assessment.complies ? 'exception' : 'satisfied'
    const sameAuthor = source.authorUuid === target.authorUuid
    return [{ uuid: `${source.uuid}:${target.uuid}`, source, target, sameAuthor,
      incorporated: source.uuid !== target.parentUuid, agreement, agreementStatus,
      exceptionReason: agreementStatus === 'exception' ? (assessment?.exceptionReason ?? '未能证明满足约定') : undefined }]
  }))
}

/** 本次各直接来源只使用自己节点的约定，不沿祖先继承。 */
export function getActionSourceAgreements(actions: ActionNode[], nodeUuid: string): ActionReference[] {
  const byId = new Map(actions.map((node) => [node.uuid, node]))
  return actions.filter((node) => node.uuid === nodeUuid).flatMap((target) => getActionParentUuids(target).flatMap((sourceUuid): ActionReference[] => {
    const source = byId.get(sourceUuid)
    if (!source || source.graphUuid !== target.graphUuid) return []
    // 约定只存在于不同用户之间；自己的来源只承接行动，不显示约定核对。
    if (source.authorUuid === target.authorUuid) return []
    const assessment = target.referenceAgreements?.find((item) => item.sourceUuid === sourceUuid)
    const agreement = { markdown: source.agreementMarkdown ?? '' }
    const agreementStatus = !agreement.markdown.trim() ? 'unrestricted'
      : !assessment || !assessment.complies ? 'exception' : 'satisfied'
    return [{ uuid: `${source.uuid}:${target.uuid}`, source, target, sameAuthor: false,
      incorporated: source.uuid !== target.parentUuid, agreement, agreementStatus,
      exceptionReason: agreementStatus === 'exception' ? (assessment?.exceptionReason ?? '未能证明满足约定') : undefined }]
  })).filter((reference) => reference.agreementStatus !== 'unrestricted')
}
