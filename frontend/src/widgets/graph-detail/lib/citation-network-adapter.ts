import type { ActionCitation, ActionNode } from '../../../entities/expression/model/node-types'
import type { GraphCitationNetwork } from '../../../entities/expression/model/types'
import type { UserProfile } from '../../../entities/profile/model/types'

/** 将论文式表达的引文网络转换为 ActionGraph（Cytoscape）所需的节点与作者列表；仅保留在本图内存在至少一条引用连线的节点。 */
export function adaptCitationNetworkForGraph(
  network: GraphCitationNetwork | undefined,
  existingUsers: UserProfile[],
): { actions: ActionNode[]; users: UserProfile[]; totalExpressionCount: number } {
  if (!network?.expressions.length) {
    return { actions: [], users: existingUsers, totalExpressionCount: 0 }
  }

  const exprIdSet = new Set(network.expressions.map((expr) => expr.uuid))
  const userMap = new Map<string, UserProfile>(existingUsers.map((u) => [u.uuid, u]))
  const byTarget = new Map<string, { parentUuids: string[]; citations: ActionCitation[] }>()
  const connectedIds = new Set<string>()

  for (const cite of network.citations) {
    if (!exprIdSet.has(cite.sourceExpressionUuid) || !exprIdSet.has(cite.targetExpressionUuid)) {
      continue
    }
    connectedIds.add(cite.sourceExpressionUuid)
    connectedIds.add(cite.targetExpressionUuid)
    const entry = byTarget.get(cite.targetExpressionUuid) ?? { parentUuids: [], citations: [] }
    if (!entry.parentUuids.includes(cite.sourceExpressionUuid)) {
      entry.parentUuids.push(cite.sourceExpressionUuid)
    }
    entry.citations.push({
      sourceUuid: cite.sourceExpressionUuid,
      sourceVersion: 1,
      sourceExpressionVersionUuid: cite.sourceExpressionUuid,
      stance: cite.stance,
      opinion: cite.opinion,
      snapshot: cite.sourceMarkdownExcerpt || cite.sourceTitle,
      createdAt: cite.createdAt,
    })
    byTarget.set(cite.targetExpressionUuid, entry)
  }

  if (connectedIds.size === 0) {
    return { actions: [], users: [...userMap.values()], totalExpressionCount: network.expressions.length }
  }

  const ordered = network.expressions
    .filter((expr) => connectedIds.has(expr.uuid))
    .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt))
  const actions: ActionNode[] = ordered.map((expr, index) => {
    if (expr.author && !userMap.has(expr.author.uuid)) {
      userMap.set(expr.author.uuid, {
        uuid: expr.author.uuid,
        name: expr.author.name,
        email: '',
        avatar: expr.author.avatar,
        bio: '',
        gender: 'unknown',
        activeDays: 0,
      })
    }
    const incoming = byTarget.get(expr.uuid)
    return {
      uuid: expr.uuid,
      graphUuid: expr.graphUuid,
      number: index + 1,
      code: String(index + 1),
      authorUuid: expr.authorUuid,
      author: expr.author
        ? {
          uuid: expr.author.uuid,
          name: expr.author.name,
          email: '',
          avatar: expr.author.avatar,
          bio: '',
          gender: 'unknown',
          activeDays: 0,
        }
        : undefined,
      mergedParentUuids: incoming?.parentUuids,
      citations: incoming?.citations,
      title: expr.title,
      markdown: expr.markdown,
      expressionTitle: expr.title,
      expressionMarkdown: expr.markdown,
      citationCount: expr.citationCount,
      problem: expr.problem,
      images: [],
      createdAt: expr.createdAt,
      version: expr.version,
    }
  })

  return { actions, users: [...userMap.values()], totalExpressionCount: network.expressions.length }
}
