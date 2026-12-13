/** 发现页跨图问题列表的排序维度。 */
export type ProblemFeedSort = 'answers' | 'recent'

/** 问题类型：define（定义型，推理选出最优）或 discuss（交流型，符合规则的最新回答即最佳）。 */
export type ProblemKind = 'define' | 'discuss'

export const PROBLEM_KIND_META: Record<ProblemKind, { label: string; description: string }> = {
  define: {
    label: '定义型',
    description: '追求更优解，按规则推理出当前最佳',
  },
  discuss: {
    label: '交流型',
    description: '适合持续交流，符合规则的最新回答即当前最佳',
  },
}

export function normalizeProblemKind(raw?: string): ProblemKind {
  return raw === 'discuss' ? 'discuss' : 'define'
}

export const PROBLEM_TITLE_LIMIT = 64
export const PROBLEM_RULE_LIMIT = 2048

export type ProblemAuthorSummary = {
  uuid: string
  name: string
  avatar: string
}

export type ProblemCitationSummary = {
  sourceUuid: string
  sourceTitle?: string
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
  kind?: ProblemKind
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
