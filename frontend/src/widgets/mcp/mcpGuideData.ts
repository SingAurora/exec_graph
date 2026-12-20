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
    id: 'action',
    title: '行动记录',
    badge: '先存草稿',
    points: [
      '随手把游玩、实验或观察整理成行动草稿，支持新建与修改',
      '支持直接上传本地截图附到行动里，并可随时翻查历史行动',
    ],
  },
  {
    id: 'expression',
    title: '观点整合',
    badge: '先存草稿',
    points: [
      '结合多条行动依据与跨图引用，在本地对话中整合观点草稿',
      '支持读回长草稿续写与问题规则自核验，到「草稿」页确认发布',
    ],
  },
  {
    id: 'search',
    title: '社区洞察与整理',
    badge: '只读与标签',
    points: [
      '查看关注动态与谁引用了你，也能按作者主页分析对方真正在关注什么',
      '按关键词、引文图或个人 #标签 检索观点，并管理私有标签与草稿箱',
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
  { name: 'save_action_draft', category: '行动', summary: '保存或覆盖更新行动草稿（支持新建/编辑，最多 9 图）' },
  { name: 'create_image_upload', category: '行动', summary: '申请短效图片直传地址，上传本地截图' },
  { name: 'list_my_actions', category: '行动', summary: '浏览与检索自己已发布的个人行动列表' },
  { name: 'get_action_detail', category: '行动', summary: '读取单条行动的完整正文与配图' },
  { name: 'save_expression_draft', category: '观点', summary: '保存或更新观点草稿，附行动依据、引用与规则核验说明' },
  { name: 'list_mcp_drafts', category: '社区与整理', summary: '查看当前待网页确认发布的行动与观点草稿列表' },
  { name: 'get_mcp_draft', category: '社区与整理', summary: '读取单条待发布草稿的完整正文、配图与引用明细，便于续写修改' },
  { name: 'delete_mcp_draft', category: '社区与整理', summary: '删除一条不再需要的待发布草稿' },
  { name: 'search_expressions', category: '社区与整理', summary: '按关键词、引文图或个人私有 #标签 检索观点' },
  { name: 'get_expression_detail', category: '社区与整理', summary: '精读单篇观点的完整正文、引用与行动依据' },
  { name: 'list_my_tags', category: '社区与整理', summary: '查看自己用过的全部观点私有标签与统计数量' },
  { name: 'set_expression_tags', category: '社区与整理', summary: '为任意观点设置仅自己可见的私有标签（最多 5 个）' },
  { name: 'search_users', category: '社区与整理', summary: '按昵称或简介搜索全站公开用户与贡献统计' },
  { name: 'get_user_profile', category: '社区与整理', summary: '读取某位用户的公开主页、被引用立场分布、近期行动与代表观点' },
  { name: 'list_following_feed', category: '社区与整理', summary: '查看关注的人/图/问题的新动态、谁引用了我以及未读概览' },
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
    title: '确认连通，先逛逛站里',
    hint: '零输入，复制直接发，立刻验证 MCP 是否配通',
    prompt: '先帮我连上引序，看看站里现在有哪些引文图和热门问题，顺便看下我之前有没有记过行动或草稿。',
  },
  {
    step: '02',
    title: '随手记一条行动（支持顺带传图）',
    hint: '先沉淀真实经历与细节，存进左侧「草稿」预览发布',
    prompt: '把下面这段刚发生的经历存成引序的行动草稿，保留具体细节不要拔高；如果我同时发了截图也帮我一起上传挂到行动里：「[把你刚做完的一件事、实验或观察粘在这里]」',
  },
  {
    step: '03',
    title: '结合行动写一篇观点',
    hint: '自动关联历史行动、引用观点并自核验问题规则',
    prompt: '先翻一下我最近关于「[主题关键词]」的行动记录，再去对应引文图看看有没有相关问题和值得引用的观点；帮我整合出一篇平实、有依据的观点草稿并自核验问题规则，存好后我去网页「草稿」预览发布。',
  },
  {
    step: '04',
    title: '看谁引用了我，或研究某位作者',
    hint: '追踪关注动态，或从行动与观点推理对方真正在意什么',
    prompt: '帮我看看引序里最近有没有人引用或质疑我的观点（或者查一下作者「[昵称]」的主页行动和观点），分析对方真正在意什么，建议我从哪个切入点回应。',
  },
]
