import { describe, expect, test } from 'bun:test'
import { formatExpressionPlainTextExport, markdownToPlainText } from './format-plain-text-export.ts'

const fullDetail = {
  uuid: 'expr-1',
  code: 'E38',
  graphUuid: 'graph-1',
  graphTitle: '一锅番茄面的复盘与引用',
  authorUuid: 'user-1',
  author: { uuid: 'user-1', name: '乔', avatar: '' },
  title: '先炒蛋再下番茄更稳',
  markdown: [
    '### 核心结论',
    '',
    '蛋先盛出再炒番茄出汁[X1]，**成品不容易散**，参考了 [切块实验](https://example.com/tomato) [Y1]。',
    '',
    '- 中小火 6 分钟最稳定',
    '- ![出沙状态](/api/commands/media/file?assetUuid=11111111-1111-4111-8111-111111111111)',
    '',
    '> 关键是不急着开大火。',
  ].join('\n'),
  model: 'deepseek-flash',
  citationCount: 2,
  evidenceCount: 1,
  version: 1,
  createdAt: '2026-12-08T10:00:00+08:00',
  updatedAt: '2026-12-08T10:00:00+08:00',
  problem: {
    uuid: 'prob-1',
    title: '如何稳定炒出浓郁番茄底',
    reviewSummary: '不该出现在导出文本中的评审摘要',
  },
  evidenceActions: [
    {
      uuid: 'act-1',
      code: 'A12',
      title: '周末中午下锅实测',
      markdown: '1. 中火先炒嫩鸡蛋盛出\n2. 下番茄煸炒 6 分钟出沙\n![锅底实拍](asset:22222222-2222-4222-8222-222222222222)',
      createdAt: '2026-12-07T12:00:00+08:00',
    },
  ],
  citations: [
    {
      uuid: 'cite-1',
      graphUuid: 'graph-1',
      sourceExpressionUuid: 'expr-0',
      sourceCode: 'E12',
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
  messages: [],
}

describe('formatExpressionPlainTextExport', () => {
  test('strips markdown symbols and external URLs while keeping [X1]/[Y1] refs, image placeholders, actions, and citations', () => {
    const text = formatExpressionPlainTextExport(fullDetail)

    expect(text.startsWith('先炒蛋再下番茄更稳\n\n')).toBe(true)
    expect(text).toContain('【核心结论】')
    expect(text).toContain('蛋先盛出再炒番茄出汁[X1]，成品不容易散，参考了 切块实验 [Y1]。')
    expect(text).toContain('· 中小火 6 分钟最稳定')
    expect(text).toContain('· （配图：出沙状态）')
    expect(text).toContain('关键是不急着开大火。')

    // 行动依据与配图占位（标题后附 A12 永久编号）
    expect(text).toContain('【行动依据】')
    expect(text).toContain('[X1] 周末中午下锅实测（A12 · 2026-12-07）')
    expect(text).toContain('（配图：锅底实拍）')

    // 引用与回应（标题后附 E12 永久编号）
    expect(text).toContain('【引用与回应】')
    expect(text).toContain('[Y1] 质疑｜《番茄切块大小对出汁的影响》（E12 · 作者：林深）')
    expect(text).toContain('理由：切小块确实出汁快，\n但火太猛容易糊底。')

    // 底部来源落款（最后一行显示观点编号 E38，无外链 URL、无站内元信息）
    expect(text.endsWith('整理自「引序」 · 引文图《一锅番茄面的复盘与引用》 · 编号 E38')).toBe(true)
    expect(text).not.toContain('https://example.com')
    expect(text).not.toContain('/api/commands/media/file')
    expect(text).not.toContain('asset:')
    expect(text).not.toContain('###')
    expect(text).not.toContain('**')
    expect(text).not.toContain('deepseek-flash')
    expect(text).not.toContain('不该出现在导出文本中的评审摘要')
    expect(text).not.toContain('后续他人引用的观点')
  })

  test('omits empty action and citation blocks cleanly', () => {
    const text = formatExpressionPlainTextExport({
      ...fullDetail,
      code: undefined,
      graphTitle: undefined,
      evidenceActions: [],
      citations: [],
      citedBy: [],
    })
    expect(text).not.toContain('【行动依据】')
    expect(text).not.toContain('【引用与回应】')
    expect(text.endsWith('整理自「引序」')).toBe(true)
  })

  test('handles empty image alt text cleanly', () => {
    expect(markdownToPlainText('![](https://example.com/a.jpg)')).toBe('（配图）')
  })
})
