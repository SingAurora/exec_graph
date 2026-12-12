/** 发现页跨图问题列表的排序维度。 */
export type ProblemFeedSort = 'recent' | 'answers' | 'latest'

export const PROBLEM_TITLE_LIMIT = 64
export const PROBLEM_RULE_LIMIT = 2048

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
  ruleText: string
  bestAnswerUuid?: string
  bestNodeUuid?: string
  bestGeneration: number
  answerCount: number
  followerCount?: number
  version: number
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

export type FollowedProblem = ProblemView & {
  unreadAnswerCount: number
  bestUpdated: boolean
  ruleUpdated: boolean
  latestUpdateUuid?: string
}

export type FollowedProblemPage = Omit<ProblemPage, 'items'> & { items: FollowedProblem[] }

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

export function validateProblemRuleText(raw: string): string {
  const trimmed = raw.trim()
  if (!trimmed) return ''
  if ([...trimmed].length > PROBLEM_RULE_LIMIT) {
    return `回应与评优规则不能超过 ${PROBLEM_RULE_LIMIT} 字`
  }
  return ''
}
