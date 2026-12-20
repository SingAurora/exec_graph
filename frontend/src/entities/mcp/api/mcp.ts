import { getAPI, postAPI } from '../../../shared/api/client'
import type { PersonalActionView } from '../../personal-action/model/types'
import type { ProblemKind } from '../../problem/model/types'

export type McpTokenView = {
  uuid: string
  name: string
  tokenPrefix: string
  lastUsedAt?: string
  createdAt: string
}

export type CreateMcpTokenResult = {
  token: McpTokenView
  value: string
}

export type McpDraftKind = 'action' | 'expression'
export type McpDraftMode = 'create' | 'update'

export type McpDraftSummary = {
  uuid: string
  kind: McpDraftKind
  mode: McpDraftMode
  targetUuid?: string
  graphUuid?: string
  graphTitle?: string
  title: string
  markdown?: string
  images?: McpDraftImagePreview[]
  evidenceCount?: number
  citationCount?: number
  clientModel: string
  createdAt: string
  updatedAt: string
}

export type McpDraftImagePreview = {
  assetUuid?: string
  url: string
  altText?: string
}

export type McpDraftActionPreview = {
  actionUuid?: string
  version?: number
  title: string
  markdown: string
  images: McpDraftImagePreview[]
}

export type McpDraftCitationPreview = {
  sourceExpressionUuid: string
  sourceTitle: string
  sourceAuthorName?: string
  sourceGraphUuid?: string
  sourceGraphTitle?: string
  stance: 'adopt' | 'doubt' | 'reject'
  opinion: string
}

export type McpDraftProblemPreview = {
  uuid: string
  kind: ProblemKind
  title: string
  ruleText: string
  ruleFeedback: string
  beatsCurrentBest: boolean
}

export type McpDraftExpressionPreview = {
  expressionUuid?: string
  version?: number
  graphUuid: string
  graphTitle: string
  title: string
  markdown: string
  evidenceActions: PersonalActionView[]
  citations: McpDraftCitationPreview[]
  problem?: McpDraftProblemPreview
}

export type McpDraftDetail = McpDraftSummary & {
  action?: McpDraftActionPreview
  expression?: McpDraftExpressionPreview
}

export type PublishMcpDraftResult = {
  kind: McpDraftKind
  mode: McpDraftMode
  uuid: string
  graphUuid?: string
  title: string
}

export const mcpKeys = {
  tokens: (scope: string) => ['mcp', 'tokens', scope] as const,
  drafts: (scope: string) => ['mcp', 'drafts', scope] as const,
  draftDetail: (draftUuid: string) => ['mcp', 'draft', draftUuid] as const,
}

/** 读取当前账号已签发的有效 MCP 个人访问令牌列表。 */
export async function readMcpTokens(signal?: AbortSignal): Promise<McpTokenView[]> {
  const data = await getAPI<{ items: McpTokenView[] }>('/api/commands/mcp/token/getList', {}, { signal })
  return data.items ?? []
}

/** 签发一枚新的 MCP 个人访问令牌（仅本次响应返回完整明文）。 */
export function createMcpToken(name: string): Promise<CreateMcpTokenResult> {
  return postAPI<CreateMcpTokenResult, { name: string }>('/api/commands/mcp/token/create', { name })
}

/** 吊销当前账号下指定 UUID 的 MCP 访问令牌。 */
export function revokeMcpToken(tokenUuid: string): Promise<{ revoked: boolean }> {
  return postAPI<{ revoked: boolean }, { tokenUuid: string }>('/api/commands/mcp/token/revoke', { tokenUuid })
}

/** 读取当前账号等待网页只读预览与确认发布的 MCP 草稿列表。 */
export async function readMcpDrafts(signal?: AbortSignal): Promise<McpDraftSummary[]> {
  const data = await getAPI<{ items: McpDraftSummary[] }>('/api/commands/mcp/draft/getList', {}, { signal })
  return data.items ?? []
}

/** 读取单条待发布 MCP 草稿的水合只读预览详情。 */
export function readMcpDraft(draftUuid: string, signal?: AbortSignal): Promise<McpDraftDetail> {
  return getAPI<McpDraftDetail>('/api/commands/mcp/draft/getInfo', { draftUuid }, { signal })
}

/** 在网页端确认发布一条 MCP 行动或观点草稿。 */
export function publishMcpDraft(draftUuid: string): Promise<PublishMcpDraftResult> {
  return postAPI<PublishMcpDraftResult, { draftUuid: string }>('/api/commands/mcp/draft/publish', { draftUuid })
}

/** 放弃一条不再需要的 MCP 草稿。 */
export function deleteMcpDraft(draftUuid: string): Promise<{ deleted: boolean }> {
  return postAPI<{ deleted: boolean }, { draftUuid: string }>('/api/commands/mcp/draft/delete', { draftUuid })
}
