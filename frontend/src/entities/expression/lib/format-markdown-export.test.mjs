import { describe, expect, test } from 'bun:test'
import { formatExpressionMarkdownExport } from './format-markdown-export.ts'

const fullDetail = {
  uuid: 'expr-1',
  graphUuid: 'graph-1',
  graphTitle: '一锅番茄面的复盘与引用',
  authorUuid: 'user-1',
  author: { uuid: 'user-1', name: '乔', avatar: '' },
  title: '先炒蛋再下番茄更稳',
  markdown: '蛋先盛出再炒番茄出汁，成品不容易散。\n\n中小火 6 分钟最稳定。',
  model: 'deepseek-flash',
  citationCount: 2,
  evidenceCount: 1,
  version: 1,
  createdAt: '2026-12-08T10:00:00+08:00',
  updatedAt: '2026-12-08T10:00:00+08:00',
  problem: {
    uuid: 'prob-1',
    kind: 'define',
    title: '如何稳定炒出浓郁番茄底',
    reviewSummary: '不该出现在导出文本中的评审摘要',
    reviewReasoningMarkdown: '不该出现在导出文本中的评审推理链',
    reviewModel: 'deepseek-flash',
  },
  evidenceActions: [
    {
      uuid: 'act-1',
      title: '周末中午下锅实测',
      markdown: '1. 中火先炒嫩鸡蛋盛出\n2. 下番茄煸炒 6 分钟出沙',
      createdAt: '2026-12-07T12:00:00+08:00',
    },
  ],
  citations: [
    {
      uuid: 'cite-1',
      graphUuid: 'graph-1',
      sourceExpressionUuid: 'expr-0',
      sourceTitle: '番茄切块大小对出汁的影响',
      sourceAuthor: { uuid: 'user-2', name: '林深', avatar: '' },
      targetExpressionUuid: 'expr-1',
      stance: 'doubt',
      opinion: '切小块确实出汁快，\n但火太猛容易糊底。',
      createdAt: '2026-12-08T10:00:00+08:00',
    },
  ],
  citedBy: [
    {
      uuid: 'cite-in-1',
      sourceExpressionUuid: 'expr-1',
      targetExpressionUuid: 'expr-2',
      targetTitle: '后续他人引用的观点',
      targetAuthor: { uuid: 'user-3', name: '阿明', avatar: '' },
      stance: 'adopt',
      opinion: '不该被导出的他人评价',
      createdAt: '2026-12-09T10:00:00+08:00',
    },
  ],
  messages: [
    {
      uuid: 'msg-1',
      sequenceNumber: 1,
      speaker: 'user',
      body: '帮我基于周末实测整理观点。\n突出中小火 6 分钟的稳定性。',
      createdAt: '2026-12-08T09:57:00+08:00',
    },
    {
      uuid: 'msg-2',
      sequenceNumber: 2,
      speaker: 'ai',
      body: '已结合实测提炼出核心火候结论。',
      createdAt: '2026-12-08T09:58:00+08:00',
    },
  ],
}

describe('formatExpressionMarkdownExport', () => {
  test('formats full expression with evidence full text, citations, AI conversation, and source footer while excluding review and citedBy', () => {
    const md = formatExpressionMarkdownExport(fullDetail)

    expect(md).toContain('# 先炒蛋再下番茄更稳')
    expect(md).toContain('> 作者：乔 · 发布于 2026年12月8日 10:00')
    expect(md).toContain('> 引文图：一锅番茄面的复盘与引用')
    expect(md).toContain('> 回应问题：如何稳定炒出浓郁番茄底')
    expect(md).toContain('蛋先盛出再炒番茄出汁，成品不容易散。')

    // 行动依据全文
    expect(md).toContain('## 行动依据')
    expect(md).toContain('### 1. 周末中午下锅实测（2026-12-07）')
    expect(md).toContain('1. 中火先炒嫩鸡蛋盛出\n2. 下番茄煸炒 6 分钟出沙')

    // 引用与回应（多行理由保持缩进引用块）
    expect(md).toContain('## 引用与回应')
    expect(md).toContain('- **【质疑】《番茄切块大小对出汁的影响》**（作者：林深）')
    expect(md).toContain('  > 理由：切小块确实出汁快，\n  > 但火太猛容易糊底。')

    // AI 对话过程
    expect(md).toContain('## AI 协作推演过程')
    expect(md).toContain('> 生成模型：deepseek-flash')
    expect(md).toContain('**乔**：\n> 帮我基于周末实测整理观点。\n> 突出中小火 6 分钟的稳定性。')
    expect(md).toContain('**AI**：\n\n已结合实测提炼出核心火候结论。')

    // 尾部来源落款
    expect(md.endsWith('---\n\n*整理自引序（Exec Graph）*')).toBe(true)

    // 不附带规则核验与被引用
    expect(md).not.toContain('不该出现在导出文本中的评审摘要')
    expect(md).not.toContain('不该出现在导出文本中的评审推理链')
    expect(md).not.toContain('后续他人引用的观点')
    expect(md).not.toContain('不该被导出的他人评价')
  })

  test('omits empty evidence, citation, and conversation sections cleanly', () => {
    const md = formatExpressionMarkdownExport({
      ...fullDetail,
      graphTitle: undefined,
      problem: undefined,
      evidenceActions: [],
      citations: [],
      citedBy: [],
      messages: [],
    })

    expect(md).toContain('# 先炒蛋再下番茄更稳')
    expect(md).not.toContain('> 引文图：')
    expect(md).not.toContain('> 回应问题：')
    expect(md).not.toContain('## 行动依据')
    expect(md).not.toContain('## 引用与回应')
    expect(md).not.toContain('## AI 协作推演过程')
    expect(md).toContain('*整理自引序（Exec Graph）*')
  })
})
