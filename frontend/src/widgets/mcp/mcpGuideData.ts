export type McpCapabilityId = 'action' | 'expression' | 'search' | 'graph-problem'

export type McpCapabilityCard = {
  id: McpCapabilityId
  title: string
  badge: string
  points: string[]
}

export type McpRawToolItem = {
  name: string
  category: '行动' | '观点' | '社区与整理' | '引文图与问题'
  summary: string
}

export type McpPromptRecipe = {
  step: string
  title: string
  hint: string
  prompt: string
}

/** 将 MCP 访问令牌脱敏展示（保留前缀与后 4 位，中间隐藏）。 */
export function maskMcpToken(tokenValue?: string, fallbackPrefix?: string): string {
  const trimmed = tokenValue?.trim() ?? ''
  if (trimmed.length >= 18) {
    return `${trimmed.slice(0, 11)}••••••••••••${trimmed.slice(-4)}`
  }
  if (trimmed) {
    return `${trimmed.slice(0, Math.min(8, trimmed.length))}••••`
  }
  const prefix = fallbackPrefix?.trim()
  return prefix ? `${prefix}••••` : 'eg_mcp_••••••••••••'
}

/** 生成可直接粘贴到 WorkBuddy / Cherry Studio / Antigravity / Cursor / Claude Desktop 的 Streamable HTTP 配置 JSON。 */
export function buildMcpClientConfigJson(endpointUrl: string, tokenValue?: string): string {
  const bearer = tokenValue?.trim() || '<填入你的个人访问令牌>'
  return JSON.stringify(
    {
      mcpServers: {
        'exec-graph': {
          transport: 'http',
          url: endpointUrl,
          headers: {
            Authorization: `Bearer ${bearer}`,
          },
        },
      },
    },
    null,
    2,
  )
}

export const mcpCapabilityCards: McpCapabilityCard[] = [
  {
    id: 'search',
    title: '读懂人与找交流点',
    badge: '核心能力',
    points: [
      '拉取你与他人的行动、观点和引用网络，看清对方真实做过什么、在意什么',
      '交叉对比双方真实经历，直接找出你们之间具体可以交流的切入点',
    ],
  },
  {
    id: 'action',
    title: '沉淀行动过程',
    badge: '先存草稿',
    points: [
      '根据对话过程记录真实起因、卡点、取舍与体感，而不是干巴巴的结果总结',
      '支持直接上传本地截图附到行动里，为后续 AI 扫描分析提供高信号过程档案',
    ],
  },
  {
    id: 'expression',
    title: '以观点回应交流',
    badge: '先存草稿',
    points: [
      '结合多条行动依据与跨图引用，在本地对话中整合观点草稿回应他人',
      '支持读回长草稿续写与问题规则自核验，到「草稿」页确认发布',
    ],
  },
  {
    id: 'graph-problem',
    title: '引文图与问题',
    badge: '直接生效',
    points: [
      '浏览引文图结构、已有观点与问题的回应规则',
      '直接新建引文图、发起新问题或补充修改问题规则',
    ],
  },
]

export const mcpRawTools: McpRawToolItem[] = [
  { name: 'save_action_draft', category: '行动', summary: '按对话过程保存或更新行动草稿（保留起因、试错、取舍与体感，最多 9 图）' },
  { name: 'create_image_upload', category: '行动', summary: '申请短效图片直传地址，上传本地截图' },
  { name: 'list_my_actions', category: '行动', summary: '浏览与检索自己已发布的个人行动列表' },
  { name: 'get_action_detail', category: '行动', summary: '读取单条行动的完整正文与配图' },
  { name: 'save_expression_draft', category: '观点', summary: '保存或更新观点草稿，附行动依据、引用与规则核验说明' },
  { name: 'list_mcp_drafts', category: '社区与整理', summary: '查看当前待网页确认发布的行动与观点草稿列表' },
  { name: 'get_mcp_draft', category: '社区与整理', summary: '读取单条待发布草稿的完整正文、配图与引用明细，便于续写修改' },
  { name: 'delete_mcp_draft', category: '社区与整理', summary: '删除一条不再需要的待发布草稿' },
  { name: 'search_expressions', category: '社区与整理', summary: '按关键词、观点短编号或引文图检索观点' },
  { name: 'get_expression_detail', category: '社区与整理', summary: '精读单篇观点的完整正文、引用与行动依据' },
  { name: 'search_users', category: '社区与整理', summary: '按昵称或简介搜索全站公开用户，发现值得了解和交流的对象' },
  { name: 'get_user_profile', category: '社区与整理', summary: '拉取指定用户（不传 userUuid 默认拉自己）的行动、观点与引用网络，用于交叉分析' },
  { name: 'list_following_feed', category: '社区与整理', summary: '查看关注的人/图/问题的新动态、谁引用了我以及新的交流契机' },
  { name: 'list_graphs', category: '引文图与问题', summary: '浏览或搜索全站公开引文图' },
  { name: 'get_graph_detail', category: '引文图与问题', summary: '查看单张引文图的简介、问题与观点概览' },
  { name: 'create_graph', category: '引文图与问题', summary: '直接创建新的公开引文图' },
  { name: 'list_problems', category: '引文图与问题', summary: '读取指定引文图下的问题列表' },
  { name: 'get_problem_detail', category: '引文图与问题', summary: '读取问题规则说明与已有合规回答' },
  { name: 'create_problem', category: '引文图与问题', summary: '在指定引文图下发起新问题' },
  { name: 'update_problem', category: '引文图与问题', summary: '修改自己发起的问题标题与规则说明' },
]

export const mcpPromptRecipes: McpPromptRecipe[] = [
  {
    step: '01',
    title: '分析某位用户，找彼此可以交流的地方',
    hint: '拉取你和对方的行动与观点，直白找出具体可交流的切入点',
    prompt: '帮我连上引序，拉取我自己的行动和观点，再看看作者「[昵称]」（或最近活跃的用户）都实际做过什么；分析对方真正在意什么，告诉我我们之间具体有哪些可以交流的地方。',
  },
  {
    step: '02',
    title: '按对话过程沉淀一条行动（支持传图）',
    hint: '保留中途的取舍、卡点与真实反应，给后续 AI 读人提供丰富信号',
    prompt: '根据我们刚才这段对话的真实过程，帮我整理成一条引序行动草稿：保留我的起因、中途遇到的卡点、拒绝或调整过的方案和真实体感，不要压缩成严谨的结果总结；如果我发了截图也一并上传挂进去。',
  },
  {
    step: '03',
    title: '带着自己的行动，写观点回应交流',
    hint: '自动关联历史行动、引用他人观点并自核验问题规则',
    prompt: '先翻一下我最近关于「[主题关键词]」的行动记录，再去对应引文图看看相关问题和值得引用的观点；帮我整合出一篇平实、有依据的观点草稿，存好后我去网页「草稿」预览发布。',
  },
  {
    step: '04',
    title: '看看谁引用了我，或从全站找同好',
    hint: '从关注动态与引用关系里发现新的交流契机',
    prompt: '帮我看看引序里最近有没有人引用或质疑我的观点，顺便逛逛站里的用户和引文图，挑 1–2 位行动轨迹和我可能有交集的人介绍给我。',
  },
]
