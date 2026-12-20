import { getAPI } from '../../../shared/api/client'
import type { FollowedSources } from '../model/types'
import type { GraphView } from '../../graph/api/graphs'
import type { UserProfile } from '../../profile/model/types'
import type { FollowedProblemPage } from '../../problem/model/types'
import type { ActionNode } from '../../expression/model/node-types'
import type { ActionReference } from '../../expression/lib/references'
import type { ExpressionCitationPage, ExpressionPage, ExpressionView } from '../../expression/model/types'

/** Account-scoped subscription cache identity. */
export const followingKeys = { sources: (scope: string) => ['following', scope] as const }

/** Reads the current user's subscriptions. */
export function readFollowing(signal?: AbortSignal): Promise<FollowedSources> {
  return getAPI('/api/commands/following/source/getList', {}, { signal })
}

export type FollowingActionPage = {
  items: ActionNode[]
  actions: ActionNode[]
  expressions?: ExpressionView[]
  references?: ActionReference[]
  graphs: GraphView[]
  total: number
  hasMore: boolean
}

export type FollowingGraphPage = { items: GraphView[]; total: number }
export type FollowingUserPage = { items: UserProfile[]; total: number }

export const followingTabKeys = {
  expressions: (scope: string) => ['following', scope, 'expressions'] as const,
  problems: (scope: string) => ['following', scope, 'problems'] as const,
  citations: (scope: string) => ['following', scope, 'citations'] as const,
  graphs: (scope: string) => ['following', scope, 'graphs'] as const,
  users: (scope: string) => ['following', scope, 'users'] as const,
}

export async function readFollowingExpressions(signal?: AbortSignal): Promise<FollowingActionPage> {
  const data = await getAPI<ExpressionPage>('/api/commands/following/expression/getList', { page: 1, pageSize: 50 }, { signal })
  const items: ActionNode[] = data.items.map((expr, idx) => ({
    uuid: expr.uuid,
    graphUuid: expr.graphUuid,
    number: idx + 1,
    authorUuid: expr.authorUuid,
    author: expr.author ? { uuid: expr.author.uuid, name: expr.author.name, email: '', gender: 'unknown', bio: '', avatar: expr.author.avatar, activeDays: 0 } : undefined,
    markdown: expr.markdown,
    expressionTitle: expr.title,
    expressionMarkdown: expr.markdown,
    citationCount: expr.citationCount,
    problem: expr.problem,
    images: [],
    createdAt: expr.createdAt,
    version: expr.version,
  }))
  const graphMap = new Map<string, GraphView>()
  for (const expr of data.items) {
    if (!graphMap.has(expr.graphUuid)) {
      graphMap.set(expr.graphUuid, {
        uuid: expr.graphUuid,
        ownerUuid: expr.authorUuid,
        participantUuids: [],
        title: expr.graphTitle || '引文图',
        description: '',
        version: 1,
        createdAt: expr.createdAt,
        updatedAt: expr.updatedAt,
      })
    }
  }
  return { items, actions: items, expressions: data.items, graphs: [...graphMap.values()], total: data.total, hasMore: data.hasMore }
}

/** 读取已关注话题及其未读更新。 */
export function readFollowingProblems(page: number, signal?: AbortSignal): Promise<FollowedProblemPage> {
  return getAPI('/api/commands/following/problem/getList', { page }, { signal })
}

export async function readFollowingCitations(signal?: AbortSignal): Promise<FollowingActionPage> {
  const data = await getAPI<ExpressionCitationPage>('/api/commands/following/citation/getList', { page: 1, pageSize: 50 }, { signal })
  const actionsMap = new Map<string, ActionNode>()
  const graphMap = new Map<string, GraphView>()
  const targets: ActionNode[] = []
  const references: ActionReference[] = []
  let seq = 1
  for (const cite of data.items) {
    const graphUuid = cite.graphUuid ?? ''
    const sourceGraphUuid = cite.sourceGraphUuid || graphUuid
    const targetGraphUuid = cite.targetGraphUuid || graphUuid
    if (targetGraphUuid && !graphMap.has(targetGraphUuid)) {
      graphMap.set(targetGraphUuid, {
        uuid: targetGraphUuid,
        ownerUuid: cite.targetAuthor?.uuid ?? '',
        participantUuids: [],
        title: cite.graphTitle || '引文图',
        description: '',
        version: 1,
        createdAt: cite.createdAt,
        updatedAt: cite.createdAt,
      })
    }
    if (sourceGraphUuid && !graphMap.has(sourceGraphUuid)) {
      graphMap.set(sourceGraphUuid, {
        uuid: sourceGraphUuid,
        ownerUuid: cite.sourceAuthor?.uuid ?? '',
        participantUuids: [],
        title: cite.sourceGraphTitle || cite.graphTitle || '引文图',
        description: '',
        version: 1,
        createdAt: cite.createdAt,
        updatedAt: cite.createdAt,
      })
    }
    let sourceNode = actionsMap.get(cite.sourceExpressionUuid)
    if (!sourceNode) {
      sourceNode = {
        uuid: cite.sourceExpressionUuid,
        graphUuid: sourceGraphUuid,
        number: seq++,
        authorUuid: cite.sourceAuthor?.uuid ?? '',
        author: cite.sourceAuthor ? { uuid: cite.sourceAuthor.uuid, name: cite.sourceAuthor.name, email: '', gender: 'unknown', bio: '', avatar: cite.sourceAuthor.avatar, activeDays: 0 } : undefined,
        markdown: cite.sourceMarkdownExcerpt ?? '',
        expressionTitle: cite.sourceTitle,
        expressionMarkdown: cite.sourceMarkdownExcerpt ?? '',
        images: [],
        createdAt: cite.createdAt,
        version: 1,
      }
      actionsMap.set(cite.sourceExpressionUuid, sourceNode)
    }
    const existingTarget = actionsMap.get(cite.targetExpressionUuid)
    const citationEntry = {
      uuid: cite.uuid,
      sourceUuid: cite.sourceExpressionUuid,
      sourceVersion: 1,
      sourceExpressionVersionUuid: cite.sourceExpressionUuid,
      stance: cite.stance,
      opinion: cite.opinion,
      snapshot: cite.sourceMarkdownExcerpt ?? cite.sourceTitle,
      createdAt: cite.createdAt,
    }
    let targetNode: ActionNode
    if (existingTarget) {
      const merged = existingTarget.mergedParentUuids ?? []
      if (!merged.includes(cite.sourceExpressionUuid)) {
        existingTarget.mergedParentUuids = [...merged, cite.sourceExpressionUuid]
      }
      existingTarget.citations = [...(existingTarget.citations ?? []), citationEntry]
      targetNode = existingTarget
    } else {
      targetNode = {
        uuid: cite.targetExpressionUuid,
        graphUuid: targetGraphUuid,
        mergedParentUuids: [cite.sourceExpressionUuid],
        number: seq++,
        authorUuid: cite.targetAuthor?.uuid ?? '',
        author: cite.targetAuthor ? { uuid: cite.targetAuthor.uuid, name: cite.targetAuthor.name, email: '', gender: 'unknown', bio: '', avatar: cite.targetAuthor.avatar, activeDays: 0 } : undefined,
        markdown: cite.targetTitle ?? '',
        expressionTitle: cite.targetTitle,
        expressionMarkdown: cite.targetTitle ?? '',
        citations: [citationEntry],
        images: [],
        createdAt: cite.createdAt,
        version: 1,
      }
      actionsMap.set(cite.targetExpressionUuid, targetNode)
      targets.push(targetNode)
    }
    references.push({
      uuid: cite.uuid || `${sourceNode.uuid}:${targetNode.uuid}`,
      source: sourceNode,
      target: targetNode,
      sameAuthor: sourceNode.authorUuid === targetNode.authorUuid,
      incorporated: true,
      isCitation: true,
      stance: cite.stance,
      opinion: cite.opinion,
      snapshot: cite.sourceMarkdownExcerpt ?? cite.sourceTitle,
      createdAt: cite.createdAt,
    })
  }
  return { items: targets, actions: [...actionsMap.values()], references, graphs: [...graphMap.values()], total: data.total, hasMore: data.hasMore }
}

export function readFollowingGraphs(signal?: AbortSignal): Promise<FollowingGraphPage> {
  return getAPI('/api/commands/following/graph/getList', { page: 1, pageSize: 50 }, { signal })
}

export function readFollowingUsers(signal?: AbortSignal): Promise<FollowingUserPage> {
  return getAPI('/api/commands/following/user/getList', { page: 1, pageSize: 50 }, { signal })
}
