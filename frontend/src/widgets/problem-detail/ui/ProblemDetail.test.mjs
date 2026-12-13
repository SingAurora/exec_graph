import { describe, expect, test } from 'bun:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { actionWorkspaceHash, readActionWorkspaceRoute } from '../../../app/model/action-workspace-route.ts'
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

const bestAnswer = {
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
  reviewSummary: '补充了可复现温控与冰水对比，稳定性优于第 1 代',
  reviewReasoningMarkdown: '### 规则核验\n- 给出明确参数与对照\n### 对比结论\n- 比第 1 代更稳定，升级为第 2 代最佳',
  reviewModel: 'deepseek-reasoner',
  comparedBestAnswerUuid: 'ans-1',
  bestGeneration: 2,
  isCurrentBest: true,
  createdAt: '2026-12-08T11:05:00+08:00',
}

const sampleProblem = {
  uuid: 'prob-1',
  graphUuid: 'graph-1',
  authorUuid: 'alice',
  author: { uuid: 'alice', name: '乔', avatar: '' },
  title: '如何稳定做出溏心蛋？',
  ruleText: '### 实验要求\n\n- 记录 **时间与温度**。\n- 提供[对照样本](https://example.com/experiment)。\n\n![实验示意图](https://example.com/setup.jpg)',
  bestAnswerUuid: 'ans-2',
  bestNodeUuid: 'node-2',
  bestGeneration: 2,
  answerCount: 2,
  version: 1,
  bestAnswer,
  lastActivityAt: '2026-12-08T11:05:00+08:00',
  createdAt: '2026-12-08T09:00:00+08:00',
  updatedAt: '2026-12-08T11:05:00+08:00',
}

describe('graph problem workbench & routing', () => {
  test('ProblemDetailContent highlights best answer, expandable AI reasoning chain, and rejected draft feedback', () => {
    const answers = {
      items: [bestAnswer],
      total: 1,
      page: 1,
      pageSize: 30,
      hasMore: false,
      myRejected: {
        ...bestAnswer,
        uuid: 'ans-rej',
        nodeUuid: 'node-1',
        nodeCode: 'Abc123',
        nodeNumber: 1,
        authorUuid: 'alice',
        reviewStatus: 'rejected',
        reviewSummary: '缺少冰水对照结果',
        reviewReasoningMarkdown: '未提供对照组说明，请补充后再试。',
        bestGeneration: 0,
        isCurrentBest: false,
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
    expect(html).toContain('<h3>实验要求</h3>')
    expect(html).toContain('<li>记录 <strong>时间与温度</strong>。</li>')
    expect(html).toContain('<li>提供<a href="https://example.com/experiment">对照样本</a>。</li>')
    expect(html).toMatch(/<img src="https:\/\/example\.com\/setup\.jpg" alt="实验示意图"/)
    expect(html).toContain('data-problem-kind="define"')
    expect(html).toContain('定义型')
    expect(html).toContain('当前最佳回答')
    expect(html).not.toContain('代当前最佳')
    expect(html).not.toContain('曾任第')
    expect(html).toContain('90 秒控温方法')
    expect(html).toContain('查看观点')
    expect(html).not.toContain('节点 Xyz789')
    // 引用区展示语义立场、被引用观点标题与作者、以及最多两行的引用理由，不再展示旧节点编号
    expect(html).toContain('data-answer-citations')
    expect(html).toContain('第 1 版方法')
    expect(html).toContain('（乔）')
    expect(html).toContain('在初版基础上缩短过熟段并增加冰水对照')
    expect(html).toMatch(/class="[^"]*line-clamp-2[^"]*"[^>]*data-answer-citation-opinion/)
    expect(html).not.toContain('>节点 Abc123<')
    // 底部 AI 评优注脚默认收起且最多两行截断，不把详细推理链和模型名直接铺满首屏
    expect(html).toContain('data-answer-review-footnote')
    expect(html).toContain('评优依据')
    expect(html).toContain('补充了可复现温控与冰水对比，稳定性优于第 1 代')
    expect(html).toMatch(/class="[^"]*line-clamp-2[^"]*"[^>]*data-answer-review-summary/)
    expect(html).toContain('data-answer-review-toggle')
    expect(html).toContain('详情')
    expect(html).not.toContain('data-answer-review-detail')
    expect(html).toContain('你最近提交的节点 Abc123 暂未通过规则评审')
    expect(html).toContain('修改观点后重新提交')
  })

  test('ProblemAnswerCard differentiates define vs discuss review labels, renders expanded detail on request, and hides toggle when reasoning duplicates summary', () => {
    const expandedDefineHtml = renderToStaticMarkup(createElement(ProblemAnswerCard, {
      answer: bestAnswer,
      problemKind: 'define',
      defaultReasoningOpen: true,
      onOpenNode() {},
    }))
    expect(expandedDefineHtml).toContain('评优依据')
    expect(expandedDefineHtml).toContain('收起')
    expect(expandedDefineHtml).toContain('data-answer-review-detail')
    expect(expandedDefineHtml).toContain('模型：deepseek-reasoner')
    expect(expandedDefineHtml).toContain('评审推理链')

    const discussWithExtraReasoningHtml = renderToStaticMarkup(createElement(ProblemAnswerCard, {
      answer: {
        ...bestAnswer,
        citations: [{
          ...bestAnswer.citations[0],
          sourceTitle: undefined,
        }],
        reviewSummary: '附带真实下锅实测与半勺用量细节，且补充了减盐副作用控制。',
        reviewReasoningMarkdown: '详细规则对照：问题要求至少一次真实下锅尝试并说明用量。',
      },
      problemKind: 'discuss',
      nodeTitleByUuid: new Map([['node-1', '第 1 版方法']]),
      onOpenNode() {},
    }))
    // 交流型问题只展示最多两行的符合理由，不展开多余的规则核验过程；引用缺 sourceTitle 时用图节点标题兜底
    expect(discussWithExtraReasoningHtml).toContain('第 1 版方法')
    expect(discussWithExtraReasoningHtml).toContain('规则核验')
    expect(discussWithExtraReasoningHtml).toContain('附带真实下锅实测与半勺用量细节，且补充了减盐副作用控制。')
    expect(discussWithExtraReasoningHtml).toMatch(/class="[^"]*line-clamp-2[^"]*"[^>]*data-answer-review-summary/)
    expect(discussWithExtraReasoningHtml).not.toContain('评优依据')
    expect(discussWithExtraReasoningHtml).not.toContain('data-answer-review-toggle')
    expect(discussWithExtraReasoningHtml).not.toContain('data-answer-review-detail')
  })

  test('ProblemDetailContent renders empty state cleanly when problem has no answers yet', () => {
    const emptyProblem = {
      ...sampleProblem,
      bestAnswerUuid: undefined,
      bestNodeUuid: undefined,
      bestGeneration: 0,
      answerCount: 0,
      bestAnswer: undefined,
    }
    const html = renderToStaticMarkup(createElement(ProblemDetailContent, {
      problem: emptyProblem,
      answers: { items: [], total: 0, page: 1, pageSize: 30, hasMore: false },
      actions: [],
      currentUserUuid: 'bob',
      onOpenNode() {},
      onEditExpressionForProblem() {},
    }))

    expect(html).toContain('暂无最佳回答')
    expect(html).toContain('第 1 条通过问题规则校验的回答将自动成为当前最佳')
    expect(html).not.toContain('第 1 代最佳')
    expect(html).not.toContain('编辑问题')

    const discussHtml = renderToStaticMarkup(createElement(ProblemDetailContent, {
      problem: { ...sampleProblem, kind: 'discuss' },
      answers: { items: [bestAnswer], total: 1, page: 1, pageSize: 30, hasMore: false },
      actions,
      currentUserUuid: 'bob',
      onOpenNode() {},
      onEditExpressionForProblem() {},
    }))
    expect(discussHtml).toContain('data-problem-kind="discuss"')
    expect(discussHtml).toContain('交流型')
    expect(discussHtml).toContain('最新回答')
    expect(discussHtml).not.toContain('当前最佳回答')
    expect(discussHtml).not.toContain('代当前最佳')
  })

  test('CreateProblemForm and RespondProblemBody show kind selector, concise rule form, and response modes', () => {
    const createHtml = renderToStaticMarkup(createElement(CreateProblemForm, {
      onClose() {},
      onSubmit() {},
    }))
    expect(createHtml).toContain('发起问题')
    expect(createHtml).toContain('问题类型')
    expect(createHtml).toContain('data-problem-kind-option="define"')
    expect(createHtml).toContain('data-problem-kind-option="discuss"')
    expect(createHtml).toContain('定义型')
    expect(createHtml).toContain('交流型')
    expect(createHtml).toContain('问题规则')
    expect(createHtml).toContain('placeholder="写明你想界定或求解的问题"')
    expect(createHtml).not.toContain('导入 Markdown 文件')
    expect(createHtml).not.toContain('跳过图片')
    expect(createHtml).not.toContain('支持 Markdown')
    expect(createHtml).not.toContain('背景说明')

    const editHtml = renderToStaticMarkup(createElement(CreateProblemForm, {
      problem: { ...sampleProblem, kind: 'discuss' },
      onClose() {},
      onSubmit() {},
    }))
    expect(editHtml).toContain('保存修改')
    expect(editHtml).toContain('placeholder="写明你想和大家交流的问题"')
    expect(editHtml).toContain('data-problem-kind-option="discuss" data-active="true"')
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

  test('actionWorkspaceHash preserves optional problemUuid across action and expression modes', () => {
    const actionHash = actionWorkspaceHash({
      mode: 'action',
      graphUuid: 'graph-1',
      parentUuid: 'node-2',
      problemUuid: 'prob-1',
    })
    expect(readActionWorkspaceRoute(new globalThis.URLSearchParams(actionHash.split('?')[1]))).toEqual({
      mode: 'action',
      graphUuid: 'graph-1',
      parentUuid: 'node-2',
      problemUuid: 'prob-1',
    })

    const expressionHash = actionWorkspaceHash({
      mode: 'expression',
      graphUuid: 'graph-1',
      nodeUuid: 'node-3',
      problemUuid: 'prob-1',
    })
    expect(readActionWorkspaceRoute(new globalThis.URLSearchParams(expressionHash.split('?')[1]))).toEqual({
      mode: 'expression',
      graphUuid: 'graph-1',
      nodeUuid: 'node-3',
      problemUuid: 'prob-1',
    })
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
