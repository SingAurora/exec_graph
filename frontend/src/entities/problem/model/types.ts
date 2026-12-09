/** 结构化引用演进规则。 */
export type ProblemCitationRule = 'cite_best' | 'cite_latest' | 'open'

/** 发现页跨图问题列表的排序维度。 */
export type ProblemFeedSort = 'recent' | 'answers' | 'latest'

export const PROBLEM_TITLE_LIMIT = 64
export const PROBLEM_DESCRIPTION_LIMIT = 2048
export const PROBLEM_RULE_LIMIT = 2048

export const PROBLEM_CITATION_RULE_LABELS: Record<ProblemCitationRule, string> = {
  cite_best: '须引用当前最佳',
  cite_latest: '须引用上一条回答',
  open: '自由引用',
}

export const PROBLEM_CITATION_RULE_DESCRIPTIONS: Record<ProblemCitationRule, string> = {
  cite_best: '除首位回答外，后续回答必须显式引用当前最佳回答，在其基础上推进或对比。',
  cite_latest: '除首位回答外，后续回答必须显式引用最新一条有效回答，按时间顺序接力演进。',
  open: '不强制要求引用特定节点，可自由引用图内任意已有表达或直接回应。',
}

export type ProblemAuthorSummary = {
  uuid: string
  name: string
  avatar: string
}

export type ProblemCitationSummary = {
  sourceUuid: string
  sourceCode: string
  sourceNumber: number
  sourceAuthor?: ProblemAuthorSummary
  stance: 'adopt' | 'doubt' | 'reject'
  opinion: string
  snapshot: string
}

export type ProblemAnswerView = {
  uuid: string
  problemUuid: string
  graphUuid: string
  nodeUuid: string
  nodeCode: string
  nodeNumber: number
  authorUuid: string
  author?: ProblemAuthorSummary
  expressionTitle: string
  expressionSnapshot: string
  citations: ProblemCitationSummary[]
  reviewStatus: 'accepted' | 'rejected'
  reviewSummary: string
  reviewReasoningMarkdown: string
  reviewModel: string
  comparedBestAnswerUuid?: string
  bestGeneration: number
  isCurrentBest: boolean
  createdAt: string
}

export type ProblemView = {
  uuid: string
  graphUuid: string
  graphTitle?: string
  authorUuid: string
  author?: ProblemAuthorSummary
  title: string
  descriptionMarkdown: string
  citationRule: ProblemCitationRule
  ruleText: string
  bestAnswerUuid?: string
  bestNodeUuid?: string
  bestGeneration: number
  answerCount: number
  version: number
  requiredCitationNodeUuid?: string
  bestAnswer?: ProblemAnswerView
  lastActivityAt: string
  createdAt: string
  updatedAt: string
}

export type ProblemPage = {
  items: ProblemView[]
  total: number
  page: number
  pageSize: number
  hasMore: boolean
}

export type ProblemAnswerPage = {
  items: ProblemAnswerView[]
  total: number
  page: number
  pageSize: number
  hasMore: boolean
  myRejected?: ProblemAnswerView
}

export function validateProblemTitle(raw: string): string {
  const trimmed = raw.trim()
  if (!trimmed) return ''
  if ([...trimmed].length > PROBLEM_TITLE_LIMIT) {
    return `问题标题不能超过 ${PROBLEM_TITLE_LIMIT} 字`
  }
  return ''
}

export function validateProblemDescription(raw: string): string {
  const trimmed = raw.trim()
  if ([...trimmed].length > PROBLEM_DESCRIPTION_LIMIT) {
    return `背景说明不能超过 ${PROBLEM_DESCRIPTION_LIMIT} 字`
  }
  return ''
}

export function validateProblemRuleText(raw: string): string {
  const trimmed = raw.trim()
  if (!trimmed) return ''
  if ([...trimmed].length > PROBLEM_RULE_LIMIT) {
    return `回应与评优规则不能超过 ${PROBLEM_RULE_LIMIT} 字`
  }
  return ''
}
