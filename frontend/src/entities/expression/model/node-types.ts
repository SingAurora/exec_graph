import type { PostImage } from '../../../shared/model/content'
import type { UserProfile } from '../../profile/model/types'

/** 观点关联的图下问题摘要标签。 */
export type ActionProblemTag = {
  uuid: string
  title: string
}

/** 观点之间的有向引用关系。 */
export type ActionCitation = {
  sourceUuid: string
  sourceVersion: number
  sourceExpressionVersionUuid: string
  opinion?: string
  snapshot: string
  createdAt: string
}

/**
 * 图谱与列表展示用的观点节点模型：承载观点正文、作者信息、引用关系及统计指标。
 */
export type ActionNode = {
  uuid: string
  graphUuid: string
  number: number
  /** 图内展示用的编号或标识。 */
  code?: string
  version?: number
  parentUuid?: string
  mergedParentUuids?: string[]
  citations?: ActionCitation[]
  authorUuid: string
  author?: UserProfile
  title?: string
  expressionTitle?: string
  citationCount?: number
  /** 个人行动支撑的公开观点数量。 */
  expressionCount?: number
  markdown: string
  expressionMarkdown?: string
  problem?: ActionProblemTag
  images: PostImage[]
  createdAt: string
}

export type ActionExpression = {
  markdown: string
  sourceNode?: ActionNode
}

export type ActionExpressionOrigin = {
  kind: 'modified' | 'inherited'
  node: ActionNode
}

export type ActionDocumentMode = 'objective' | 'expression'
