import type { ActionNode } from '../model/types'

export type AgreementGroup = {
  key: string
  markdown: string
  expressions: ActionNode[]
  participantUuids: string[]
  latestAt: string
}

/** 约定分组键：忽略行尾空白和连续空白差异，但不改变实际展示的 Markdown。 */
export function agreementKey(markdown: string) {
  return markdown.trim().replace(/\r\n/g, '\n').replace(/[ \t]+/g, ' ')
}

/** 把已发布表达按约定聚合；没有约定的表达不进入约定索引。 */
export function groupExpressionsByAgreement(expressions: ActionNode[]): AgreementGroup[] {
  const groups = new Map<string, AgreementGroup>()
  for (const expression of expressions) {
    const markdown = expression.agreementMarkdown?.trim()
    if (!markdown) continue
    const key = agreementKey(markdown)
    const group = groups.get(key) ?? { key, markdown, expressions: [], participantUuids: [], latestAt: expression.createdAt }
    group.expressions.push(expression)
    const participants = new Set(group.participantUuids)
    participants.add(expression.authorUuid)
    group.participantUuids = [...participants]
    if (expression.createdAt > group.latestAt) group.latestAt = expression.createdAt
    groups.set(key, group)
  }
  return [...groups.values()].sort((left, right) => right.latestAt.localeCompare(left.latestAt) || left.markdown.localeCompare(right.markdown))
}
