import { formatFullPublicationTime, getChinaDateKey } from '../../../shared/lib/date'
import type { ExpressionCitationStance, ExpressionDetailView } from '../model/types'

const STANCE_LABELS: Record<ExpressionCitationStance, string> = {
  adopt: '认可',
  doubt: '质疑',
  reject: '反对',
}

const EXPORT_FOOTER = '*整理自引序（Exec Graph）*'

function normalizeLines(text: string): string[] {
  return text.replace(/\r\n?/g, '\n').trim().split('\n')
}

function formatBlockquote(text: string, indent = '', firstLinePrefix = ''): string {
  const lines = normalizeLines(text)
  return lines
    .map((line, index) => {
      const prefix = index === 0 ? firstLinePrefix : ''
      const content = `${prefix}${line}`
      return content ? `${indent}> ${content}` : `${indent}>`
    })
    .join('\n')
}

/** 将观点详情组装为可直接粘贴到第三方平台的完整 Markdown 文本（不含规则核验与被引用列表）。 */
export function formatExpressionMarkdownExport(detail: ExpressionDetailView): string {
  const authorName = detail.author?.name?.trim() || detail.authorUuid || '作者'
  const title = detail.title?.trim() || '无标题观点'
  const publishedAt = formatFullPublicationTime(detail.createdAt)

  const metaLines = [
    `> 作者：${authorName} · 发布于 ${publishedAt}`,
  ]
  if (detail.graphTitle?.trim()) {
    metaLines.push(`> 引文图：${detail.graphTitle.trim()}`)
  }
  if (detail.problem?.title?.trim()) {
    metaLines.push(`> 回应问题：${detail.problem.title.trim()}`)
  }

  const sections: string[] = [
    `# ${title}\n\n${metaLines.join('  \n')}`,
  ]

  const body = detail.markdown?.trim() ?? ''
  if (body) {
    sections.push(body)
  }

  if (detail.evidenceActions.length > 0) {
    const actionBlocks = detail.evidenceActions.map((act, index) => {
      const actTitle = act.title?.trim() || '个人行动记录'
      const dateKey = getChinaDateKey(act.createdAt)
      const heading = `### ${index + 1}. ${actTitle}${dateKey ? `（${dateKey}）` : ''}`
      const actBody = act.markdown?.trim() ?? ''
      return actBody ? `${heading}\n\n${actBody}` : heading
    })
    sections.push(`---\n\n## 行动依据\n\n${actionBlocks.join('\n\n')}`)
  }

  if (detail.citations.length > 0) {
    const citationItems = detail.citations.map((cite) => {
      const stance = STANCE_LABELS[cite.stance] ?? STANCE_LABELS.adopt
      const sourceTitle = cite.sourceTitle?.trim() || '无标题观点'
      const sourceAuthor = cite.sourceAuthor?.name?.trim() || '他人作者'
      const header = `- **【${stance}】《${sourceTitle}》**（作者：${sourceAuthor}）`
      const opinion = cite.opinion?.trim() ?? ''
      if (!opinion) return header
      return `${header}\n${formatBlockquote(opinion, '  ', '理由：')}`
    })
    sections.push(`---\n\n## 引用与回应\n\n${citationItems.join('\n\n')}`)
  }

  if (detail.messages.length > 0) {
    const messageBlocks: string[] = []
    if (detail.model?.trim()) {
      messageBlocks.push(`> 生成模型：${detail.model.trim()}`)
    }
    for (const msg of detail.messages) {
      const msgBody = msg.body?.trim() ?? ''
      if (!msgBody) continue
      if (msg.speaker === 'user') {
        messageBlocks.push(`**${authorName}**：\n${formatBlockquote(msgBody)}`)
      } else {
        messageBlocks.push(`**AI**：\n\n${msgBody}`)
      }
    }
    if (messageBlocks.length > 0) {
      sections.push(`---\n\n## AI 协作推演过程\n\n${messageBlocks.join('\n\n')}`)
    }
  }

  sections.push(`---\n\n${EXPORT_FOOTER}`)

  return sections.join('\n\n')
}
