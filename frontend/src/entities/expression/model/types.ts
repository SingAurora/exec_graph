import type { ProblemKind } from '../../problem/model/types'

export type ExpressionCitationStance = 'adopt' | 'doubt' | 'reject'

export type ExpressionAuthorSummary = {
  uuid: string
  name: string
  avatar: string
}

export type ExpressionProblemTag = {
  uuid: string
  kind?: ProblemKind
  title: string
  ruleText?: string
  reviewSummary?: string
  reviewReasoningMarkdown?: string
  reviewModel?: string
}

export type EvidenceActionView = {
  uuid: string
  title: string
  markdown: string
  createdAt: string
}

export type CitationInput = {
  sourceExpressionUuid: string
  stance?: ExpressionCitationStance
  opinion?: string
}

export type ExpressionCitationView = {
  uuid: string
  graphUuid?: string
  graphTitle?: string
  sourceGraphUuid?: string
  sourceGraphTitle?: string
  sourceExpressionUuid: string
  sourceTitle: string
  sourceMarkdownExcerpt?: string
  sourceAuthor?: ExpressionAuthorSummary
  targetGraphUuid?: string
  targetGraphTitle?: string
  targetExpressionUuid: string
  targetTitle?: string
  targetAuthor?: ExpressionAuthorSummary
  stance: ExpressionCitationStance
  opinion: string
  createdAt: string
}

export type ExpressionMessageView = {
  uuid: string
  sequenceNumber: number
  speaker: 'user' | 'ai'
  body: string
  createdAt: string
}

/** 列表中展示的论文式表达摘要，突出最终观点文本。 */
export type ExpressionView = {
  uuid: string
  graphUuid: string
  graphTitle?: string
  authorUuid: string
  author?: ExpressionAuthorSummary
  title: string
  markdown: string
  model: string
  evidenceCount: number
  citationCount: number
  problem?: ExpressionProblemTag
  myTags?: string[]
  version: number
  createdAt: string
  updatedAt: string
}

export type ExpressionTagsView = {
  expressionUuid: string
  tags: string[]
}

export type TagSummaryView = {
  tag: string
  count: number
}

export type UserTagListView = {
  items: TagSummaryView[]
  allTags: string[]
}

/** 表达详情页完整响应：首屏展示最终正文，次级按需展开依据行动、引文、被引用与 AI 推理对话。 */
export type ExpressionDetailView = ExpressionView & {
  conversationUuid?: string
  evidenceActions: EvidenceActionView[]
  citations: ExpressionCitationView[]
  citedBy: ExpressionCitationView[]
  messages: ExpressionMessageView[]
}

export type ExpressionPage = {
  items: ExpressionView[]
  page: number
  pageSize: number
  total: number
  hasMore: boolean
}

export type ExpressionCitationPage = {
  items: ExpressionCitationView[]
  page: number
  pageSize: number
  total: number
  hasMore: boolean
}

/** 图详情「探索」画布所需的引文关系网络（节点为表达，边为他人引用）。 */
export type GraphCitationNetwork = {
  graphUuid: string
  expressions: ExpressionView[]
  citations: ExpressionCitationView[]
}

export type GenerateExpressionInput = {
  graphUuid: string
  expressionUuid?: string
  conversationUuid?: string
  requestKey?: string
  actionUuids: string[]
  citations: CitationInput[]
  problemUuid?: string
  message: string
}

export type ExpressionToolTraceView = {
  tool: string
  label: string
  summary: string
}

export type ExpressionGenerateStreamEvent =
  | { type: 'status'; label: string }
  | { type: 'tool_start'; tool: string; label: string }
  | { type: 'tool_done'; tool: string; label: string; summary: string }
  | { type: 'result'; result: GenerateExpressionResult }
  | { type: 'error'; error: string }

export type SuggestedCitationView = {
  uuid: string
  graphUuid: string
  graphTitle?: string
  authorUuid: string
  authorName: string
  title: string
  markdown: string
  isSelf: boolean
}

export type GenerateExpressionResult = {
  conversationUuid: string
  generationUuid: string
  model: string
  reply: string
  title: string
  markdown: string
  messages: ExpressionMessageView[]
  actionUuids: string[]
  citations: CitationInput[]
  problemUuid?: string
  problemRuleSatisfied: boolean
  problemRuleFeedback?: string
  graphPromptFeedback?: string
  toolTraces?: ExpressionToolTraceView[]
  suggestedActions?: EvidenceActionView[]
  suggestedCitations?: SuggestedCitationView[]
}

export type ExpressionDraftGenerationView = {
  uuid: string
  model: string
  title: string
  markdown: string
  problemUuid?: string
  problemRuleSatisfied: boolean
  problemRuleFeedback?: string
  graphPromptFeedback?: string
}

export type ExpressionDraftCitationItemView = {
  uuid: string
  graphUuid?: string
  graphTitle?: string
  authorUuid: string
  authorName: string
  title: string
  markdown: string
}

/** 写观点云端草稿实时指针还原结果：已删除或无权项已被后端自动剔除。 */
export type ExpressionDraftResolvedView = {
  conversationUuid?: string
  messages: ExpressionMessageView[]
  generation?: ExpressionDraftGenerationView
  problem?: ExpressionProblemTag
  actions: EvidenceActionView[]
  citations: ExpressionDraftCitationItemView[]
}
