import { describe, expect, test } from 'bun:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { CreateProblemForm } from '../../../features/problem/ui/CreateProblemDialog.tsx'
import { RespondProblemBody } from '../../../features/problem/ui/RespondProblemDialog.tsx'
import { ProblemAnswerCard } from './ProblemAnswerCard.tsx'
import { ProblemDetailContent } from './ProblemDetail.tsx'

const actions = [
  {
    uuid: 'node-1',
    graphUuid: 'graph-1',
    number: 1,
    code: 'Abc123',
    version: 2,
    authorUuid: 'alice',
    title: '初版行动',
    expressionTitle: '第 1 版方法',
    expressionMarkdown: '水开后煮 6 分钟。',
    markdown: '煮蛋记录',
    objectiveMarkdown: '煮蛋记录',
    images: [],
    citations: [],
    conversation: [],
    createdAt: '2026-12-08T10:00:00+08:00',
  },
  {
    uuid: 'node-2',
    graphUuid: 'graph-1',
    number: 2,
    code: 'Xyz789',
    version: 3,
    authorUuid: 'bob',
    title: '二次行动',
    expressionTitle: '90 秒控温方法',
    expressionMarkdown: '提前温锅 90 秒后冰水激冷。',
    markdown: '冰水对照实验',
    objectiveMarkdown: '冰水对照实验',
    images: [],
    citations: [{
      uuid: 'ref-1',
      sourceUuid: 'node-1',
      sourceVersion: 2,
      stance: 'adopt',
      opinion: '在初版基础上缩短过熟段并增加冰水对照',
      snapshot: '水开后煮 6 分钟。',
      createdAt: '2026-12-08T11:00:00+08:00',
    }],
    conversation: [],
    createdAt: '2026-12-08T11:00:00+08:00',
  },
]

const sampleAnswer = {
  uuid: 'ans-2',
  problemUuid: 'prob-1',
  graphUuid: 'graph-1',
  nodeUuid: 'node-2',
  nodeCode: 'Xyz789',
  nodeNumber: 2,
  authorUuid: 'bob',
  author: { uuid: 'bob', name: '林深', avatar: '' },
  expressionTitle: '90 秒控温方法',
  expressionSnapshot: '提前温锅 90 秒后冰水激冷。',
  citations: [{
    sourceUuid: 'node-1',
    sourceTitle: '第 1 版方法',
    sourceCode: 'Abc123',
    sourceNumber: 1,
    sourceAuthor: { uuid: 'alice', name: '乔', avatar: '' },
    stance: 'adopt',
    opinion: '在初版基础上缩短过熟段并增加冰水对照',
    snapshot: '水开后煮 6 分钟。',
  }],
  reviewStatus: 'accepted',
  reviewSummary: '补充了可复现温控与冰水对比，满足规则要求',
  reviewReasoningMarkdown: '### 规则核验\n- 给出明确参数与对照\n- 具备真实实验过程记录',
  reviewModel: 'deepseek-reasoner',
  createdAt: '2026-12-08T11:05:00+08:00',
}

const sampleProblem = {
  uuid: 'prob-1',
  graphUuid: 'graph-1',
  authorUuid: 'alice',
  author: { uuid: 'alice', name: '乔', avatar: '' },
  title: '如何稳定做出溏心蛋？',
  ruleText: '### 实验要求\n\n- 记录 **时间与温度**。\n- 提供[对照样本](https://example.com/experiment)。\n\n![实验示意图](https://example.com/setup.jpg)',
  answerCount: 2,
  version: 1,
  lastActivityAt: '2026-12-08T11:05:00+08:00',
  createdAt: '2026-12-08T09:00:00+08:00',
  updatedAt: '2026-12-08T11:05:00+08:00',
}

describe('graph problem workbench & routing', () => {
  test('ProblemDetailContent renders unified rule header, answers list, expandable review detail, and rejected feedback', () => {
    const answers = {
      items: [sampleAnswer],
      total: 1,
      page: 1,
      pageSize: 30,
      hasMore: false,
      myRejected: {
        ...sampleAnswer,
        uuid: 'ans-rej',
        nodeUuid: 'node-1',
        nodeCode: 'Abc123',
        nodeNumber: 1,
        authorUuid: 'alice',
        reviewStatus: 'rejected',
        reviewSummary: '缺少冰水对照结果',
        reviewReasoningMarkdown: '未提供对照组说明，请补充后再试。',
      },
    }

    const html = renderToStaticMarkup(createElement(ProblemDetailContent, {
      problem: sampleProblem,
      answers,
      actions,
      currentUserUuid: 'alice',
      onEditRule() {},
      onOpenNode() {},
      onEditExpressionForProblem() {},
    }))

    expect(html).toContain('如何稳定做出溏心蛋？')
    expect(html).not.toContain('须引用当前最佳')
    expect(html).toContain('title="编辑问题"')
    expect(html).not.toContain('回应此问题')
    expect(html).toContain('回应规则')
    expect(html).toContain('<h3>实验要求</h3>')
    expect(html).toContain('<li>记录 <strong>时间与温度</strong>。</li>')
    expect(html).toContain('<li>提供<a href="https://example.com/experiment">对照样本</a>。</li>')
    expect(html).toMatch(/<img src="https:\/\/example\.com\/setup\.jpg" alt="实验示意图"/)
    expect(html).not.toContain('定义型')
    expect(html).not.toContain('交流型')
    expect(html).not.toContain('当前最佳回答')
    expect(html).toContain('全部有效回答（1）')
    expect(html).toContain('90 秒控温方法')
    expect(html).toContain('data-answer-excerpt')
    expect(html).toContain('提前温锅 90 秒后冰水激冷。')
    expect(html).toContain('查看观点')
    expect(html).not.toContain('节点 Xyz789')
    // 引用区展示语义立场、被引用观点标题与作者、以及最多两行的引用理由
    expect(html).toContain('data-answer-citations')
    expect(html).toContain('第 1 版方法')
    expect(html).toContain('（乔）')
    expect(html).toContain('在初版基础上缩短过熟段并增加冰水对照')
    expect(html).toMatch(/class="[^"]*line-clamp-2[^"]*"[^>]*data-answer-citation-opinion/)
    expect(html).not.toContain('>节点 Abc123<')
    // 底部规则核验注脚默认收起且最多两行截断
    expect(html).toContain('data-answer-review-footnote')
    expect(html).toContain('规则核验')
    expect(html).not.toContain('评优依据')
    expect(html).toContain('补充了可复现温控与冰水对比，满足规则要求')
    expect(html).toMatch(/class="[^"]*line-clamp-2[^"]*"[^>]*data-answer-review-summary/)
    expect(html).toContain('data-answer-review-toggle')
    expect(html).toContain('详情')
    expect(html).not.toContain('data-answer-review-detail')
    expect(html).toContain('你最近提交的节点 Abc123 暂未通过规则评审')
    expect(html).toContain('修改观点后重新提交')
  })

  test('ProblemAnswerCard unifies review label as 规则核验, renders expanded detail when reasoning differs, and hides toggle when identical', () => {
    const expandedHtml = renderToStaticMarkup(createElement(ProblemAnswerCard, {
      answer: sampleAnswer,
      defaultReasoningOpen: true,
      onOpenNode() {},
    }))
    expect(expandedHtml).toContain('规则核验')
    expect(expandedHtml).not.toContain('评优依据')
    expect(expandedHtml).toContain('收起')
    expect(expandedHtml).toContain('data-answer-review-detail')
    expect(expandedHtml).toContain('模型：deepseek-reasoner')
    expect(expandedHtml).toContain('核验详情')

    const conciseReviewHtml = renderToStaticMarkup(createElement(ProblemAnswerCard, {
      answer: {
        ...sampleAnswer,
        citations: [{
          ...sampleAnswer.citations[0],
          sourceTitle: undefined,
        }],
        reviewSummary: '附带真实下锅实测与半勺用量细节，且补充了减盐副作用控制。',
        reviewReasoningMarkdown: '附带真实下锅实测与半勺用量细节，且补充了减盐副作用控制。',
      },
      nodeTitleByUuid: new Map([['node-1', '第 1 版方法']]),
      onOpenNode() {},
    }))
    expect(conciseReviewHtml).toContain('第 1 版方法')
    expect(conciseReviewHtml).toContain('规则核验')
    expect(conciseReviewHtml).toContain('附带真实下锅实测与半勺用量细节，且补充了减盐副作用控制。')
    expect(conciseReviewHtml).toMatch(/class="[^"]*line-clamp-2[^"]*"[^>]*data-answer-review-summary/)
    expect(conciseReviewHtml).not.toContain('data-answer-review-toggle')
    expect(conciseReviewHtml).not.toContain('data-answer-review-detail')
  })

  test('ProblemDetailContent renders empty state cleanly when problem has no answers yet', () => {
    const emptyProblem = {
      ...sampleProblem,
      answerCount: 0,
    }
    const html = renderToStaticMarkup(createElement(ProblemDetailContent, {
      problem: emptyProblem,
      answers: { items: [], total: 0, page: 1, pageSize: 30, hasMore: false },
      actions: [],
      currentUserUuid: 'bob',
      onOpenNode() {},
      onEditExpressionForProblem() {},
    }))

    expect(html).toContain('暂无回答')
    expect(html).toContain('第 1 条通过问题规则校验的回答会展示在这里')
    expect(html).not.toContain('当前最佳')
    expect(html).not.toContain('编辑问题')
  })

  test('CreateProblemForm and RespondProblemBody show concise rule form without kind selector', () => {
    const createHtml = renderToStaticMarkup(createElement(CreateProblemForm, {
      onClose() {},
      onSubmit() {},
    }))
    expect(createHtml).toContain('发起问题')
    expect(createHtml).not.toContain('问题类型')
    expect(createHtml).not.toContain('定义型')
    expect(createHtml).not.toContain('交流型')
    expect(createHtml).toContain('问题规则')
    expect(createHtml).toContain('placeholder="写明你想提出或探讨的问题"')
    expect(createHtml).not.toContain('导入 Markdown 文件')
    expect(createHtml).not.toContain('跳过图片')
    expect(createHtml).not.toContain('支持 Markdown')
    expect(createHtml).not.toContain('背景说明')

    const editHtml = renderToStaticMarkup(createElement(CreateProblemForm, {
      problem: sampleProblem,
      onClose() {},
      onSubmit() {},
    }))
    expect(editHtml).toContain('保存修改')
    expect(editHtml).toMatch(/<textarea id="problem-rule-text"[^>]*>[\s\S]*?### 实验要求[\s\S]*?- 记录 \*\*时间与温度\*\*。[\s\S]*?<\/textarea>/)

    const respondHtml = renderToStaticMarkup(createElement(RespondProblemBody, {
      problem: sampleProblem,
      actions,
      currentUserUuid: 'bob',
      onClose() {},
      onStartNewAction() {},
      onSubmitExistingNode() {},
      onEditExpressionForProblem() {},
    }))
    expect(respondHtml).toContain('新建行动并生成观点')
    expect(respondHtml).toContain('选择本引文图已有观点（1）')
    expect(respondHtml).toContain('下一步：填写行动')
  })

  test('hides respond, follow, and rule edit actions in guest read-only mode', () => {
    const guestHtml = renderToStaticMarkup(createElement(ProblemDetailContent, {
      problem: sampleProblem,
      answers: { items: [], total: 0, page: 1, pageSize: 20, hasMore: false },
      actions,
      currentUserUuid: '',
      submittingReview: false,
      onEditRule() {},
      onOpenNode() {},
      onPageChange() {},
    }))

    expect(guestHtml).toContain(sampleProblem.title)
    expect(guestHtml).not.toContain('回应此问题')
    expect(guestHtml).not.toContain('编辑问题')
    expect(guestHtml).not.toContain('关注问题')
  })
})
