import { getChinaDateKey } from '../../../shared/lib/date'
import type { ExpressionCitationStance, ExpressionDetailView } from '../model/types'

const STANCE_LABELS: Record<ExpressionCitationStance, string> = {
  adopt: '认可',
  doubt: '质疑',
  reject: '反对',
}

const SECTION_DIVIDER = '────────'

function stripInlineMarkdown(text: string): string {
  return text
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, (_whole, alt: string) => {
      const trimmed = alt.trim()
      return trimmed ? `（配图：${trimmed}）` : '（配图）'
    })
    // 保留链接文案并移除 URL，避免贴吧等社区触发外链拦截
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/~~([^~]+)~~/g, '$1')
    .replace(/(^|[\s(（[【「『])\*([^*\n]+)\*(?=$|[\s.,!?;:，。！？；：)）\]】」』])/g, '$1$2')
}

const CALLOUT_LABELS: Record<string, string> = {
  note: '说明',
  tip: '提示',
  important: '重要',
  warning: '注意',
  caution: '警示',
}

/** 将 Markdown 清洗为适合贴吧、论坛、社交平台直接粘贴的纯文本，保留 [X1]/[Y1] 角标与配图位置提示。 */
export function markdownToPlainText(markdown: string): string {
  const normalized = markdown.replace(/\r\n?/g, '\n').trim()
  if (!normalized) return ''

  const lines = normalized.split('\n')
  const out: string[] = []
  let fenceLang: string | null = null

  for (const rawLine of lines) {
    const trimmed = rawLine.trim()
    if (trimmed.startsWith('```')) {
      if (fenceLang === null) {
        fenceLang = trimmed.slice(3).trim().toLowerCase()
        if (fenceLang === 'mermaid') {
          out.push('（图示见引序原文）')
        } else if (fenceLang === 'html-widget') {
          out.push('（交互卡片见引序原文）')
        }
      } else {
        fenceLang = null
      }
      continue
    }
    if (fenceLang !== null) {
      if (fenceLang !== 'mermaid' && fenceLang !== 'html-widget') {
        out.push(rawLine)
      }
      continue
    }
    if (!trimmed) {
      out.push('')
      continue
    }
    const detailsOpen = /^:::details(?:[ \t]+(.+))?$/.exec(trimmed)
    if (detailsOpen) {
      const title = detailsOpen[1]?.trim()
      if (title) out.push(`【${stripInlineMarkdown(title)}】`)
      continue
    }
    if (trimmed === ':::') {
      continue
    }
    if (/^[-*_]{3,}$/.test(trimmed)) {
      out.push('')
      continue
    }
    const headingMatch = /^#{1,6}\s+(.+)$/.exec(trimmed)
    if (headingMatch) {
      const heading = stripInlineMarkdown(headingMatch[1].trim())
      if (heading) out.push(`【${heading}】`)
      continue
    }
    const quoteMatch = /^>\s?(.*)$/.exec(trimmed)
    if (quoteMatch) {
      const rawQuote = quoteMatch[1].trim()
      const calloutMatch = /^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]\s*(.*)$/i.exec(rawQuote)
      if (calloutMatch) {
        const label = CALLOUT_LABELS[calloutMatch[1].toLowerCase()] ?? '说明'
        const rest = stripInlineMarkdown(calloutMatch[2].trim())
        out.push(rest ? `【${label}】${rest}` : `【${label}】`)
      } else {
        const content = stripInlineMarkdown(rawQuote)
        out.push(content)
      }
      continue
    }
    const bulletMatch = /^(\s*)[-*+]\s+(.+)$/.exec(rawLine)
    if (bulletMatch) {
      const indent = bulletMatch[1]
      const content = stripInlineMarkdown(bulletMatch[2].trim())
      out.push(`${indent}· ${content}`)
      continue
    }
    out.push(stripInlineMarkdown(rawLine))
  }

  return out
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

/** 将观点详情组装为适配贴吧、论坛、社交平台直接发布的纯文本（含正文、行动依据、引用观点与无外链落款）。 */
export function formatExpressionPlainTextExport(detail: ExpressionDetailView): string {
  const title = detail.title?.trim() || '无标题观点'
  const sections: string[] = [title]

  const body = markdownToPlainText(detail.markdown ?? '')
  if (body) {
    sections.push(body)
  }

  if (detail.evidenceActions.length > 0) {
    const actionBlocks = detail.evidenceActions.map((act, index) => {
      const actTitle = act.title?.trim() || '个人行动记录'
      const actCode = act.code?.trim()
      const dateKey = getChinaDateKey(act.createdAt)
      const suffixParts = [actCode, dateKey].filter(Boolean)
      const suffix = suffixParts.length > 0 ? `（${suffixParts.join(' · ')}）` : ''
      const header = `[X${index + 1}] ${actTitle}${suffix}`
      const actBody = markdownToPlainText(act.markdown ?? '')
      return actBody ? `${header}\n${actBody}` : header
    })
    sections.push(`${SECTION_DIVIDER}\n【行动依据】\n\n${actionBlocks.join('\n\n')}`)
  }

  if (detail.citations.length > 0) {
    const citationBlocks = detail.citations.map((cite, index) => {
      const stance = STANCE_LABELS[cite.stance] ?? STANCE_LABELS.adopt
      const sourceTitle = cite.sourceTitle?.trim() || '无标题观点'
      const sourceCode = cite.sourceCode?.trim()
      const sourceAuthor = cite.sourceAuthor?.name?.trim() || '他人作者'
      const metaParts = [sourceCode, `作者：${sourceAuthor}`].filter(Boolean)
      const header = `[Y${index + 1}] ${stance}｜《${sourceTitle}》（${metaParts.join(' · ')}）`
      const opinion = markdownToPlainText(cite.opinion ?? '')
      return opinion ? `${header}\n理由：${opinion}` : header
    })
    sections.push(`${SECTION_DIVIDER}\n【引用与回应】\n\n${citationBlocks.join('\n\n')}`)
  }

  const footerParts = ['整理自「引序」']
  const graphTitle = detail.graphTitle?.trim()
  if (graphTitle) {
    footerParts.push(`引文图《${graphTitle}》`)
  }
  const exprCode = detail.code?.trim()
  if (exprCode) {
    footerParts.push(`编号 ${exprCode}`)
  }
  sections.push(`${SECTION_DIVIDER}\n${footerParts.join(' · ')}`)

  return sections.join('\n\n')
}
