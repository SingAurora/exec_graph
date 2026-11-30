import type { ActionNode } from '../model/types'
import { getActionExpression, sortActionsNewestFirst } from './expressions'

/** 一份可展示的表达，以及承载这份明确版本的行动节点。 */
export type ProfileHighlightEntry = { node: ActionNode; markdown: string }

/**
 * 精选本人分支上的本人表达；继承本人表达的不同节点保留节点身份。
 * 所选节点固定，不自动移动到后续分叉；表达只沿该节点的承接链继承，不混入合入分支。
 */
export function getProfileHighlightCandidates(actions: ActionNode[], userUuid: string): ProfileHighlightEntry[] {
  return sortActionsNewestFirst(actions).flatMap((node) => {
    const expression = getActionExpression(actions, node.uuid)
    const source = expression.sourceNode
    const authorUuid = source?.expressionSupplement?.authorUuid ?? source?.authorUuid
    const ownsBranch = node.authorUuid === userUuid || node.expressionSupplement?.authorUuid === userUuid
    return ownsBranch && authorUuid === userUuid && expression.markdown.trim()
      ? [{ node, markdown: expression.markdown }]
      : []
  })
}
