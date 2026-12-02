import type { ChatMessage, PostImage } from '../../../shared/model/content'
import type { UserProfile } from '../../profile/model/types'

/** 原型接续入口保留的模式。 */
export type BranchMode = 'continue' | 'fork'

/** 发布后的最近一次文档编辑。 */
export type ActionDocumentRevision = {
  authorUuid: string
  createdAt: string
  kind?: 'supplement' | 'modify' | 'clear'
}

/** 继续修改表达时的聊天消息，可记录实际参与该轮对话的用户。 */
export type ActionExpressionMessage = ChatMessage & { authorUuid?: string }

/** 引用表达时的立场态度。 */
export type CitationStance = 'adopt' | 'doubt' | 'reject'

/** 对其他人的一条表达（Paper）的引用；缺省态度是 adopt。 */
export type ActionCitation = {
  sourceUuid: string
  sourceVersion: number
  sourceExpressionVersionUuid: string
  stance: CitationStance
  opinion?: string
  snapshot: string
  createdAt: string
}

/**
 * 已发布的行动节点：一个 Action 同时承载行动事实和作者的表达。
 * 节点可以引用其他人的表达以建立联结；引用态度为认可（默认）、质疑或反对，doubt/reject 必须写观点。
 */
export type ActionNode = {
  uuid: string
  graphUuid: string
  number: number
  /** 图内展示用的 6 位随机标识。 */
  code?: string
  version?: number
  parentUuid?: string
  mergedParentUuids?: string[]
  citations?: ActionCitation[]
  authorUuid: string
  author?: UserProfile
  title?: string
  expressionTitle?: string
  expressionSourceNodeUuid?: string
  likeCount?: number
  commentCount?: number
  citationCount?: number
  markdown: string
  objectiveMarkdown?: string
  expressionMarkdown?: string
  expressionSupplement?: ActionDocumentRevision
  expressionStatus?: string
  nodeReady?: boolean
  expressionConversation?: ActionExpressionMessage[]
  contextSnapshot?: { directNodeUuids: string[]; historyNodeCount: number; guide?: string }
  images: PostImage[]
  conversation: ChatMessage[]
  createdAt: string
}

export type ActionExpression = {
  markdown: string
  sourceNode?: ActionNode
}

export type ActionExpressionContext = {
  nodeNumber: number
  facts: { number: number; authorUuid: string; title: string; markdown: string }[]
}

export type ActionExpressionOrigin = {
  kind: 'modified' | 'inherited'
  node: ActionNode
}

export type ActionExpressionChange = {
  kind: 'initial' | 'modified' | 'inherited' | 'cleared' | 'empty'
  source?: ActionNode
}

export type ActionDocumentMode = 'objective' | 'expression'
export type ActionDocumentUpdateMode = 'inherit' | 'update' | 'clear'

export type ActionDraft = {
  title?: string
  expressionTitle?: string
  expressionSourceNodeUuid?: string
  likeCount?: number
  commentCount?: number
  citationCount?: number
  markdown: string
  conversation: ChatMessage[]
}
