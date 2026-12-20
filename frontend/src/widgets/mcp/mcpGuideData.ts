export type McpToolGroup = {
  title: string
  subtitle: string
  tools: { name: string; summary: string }[]
}

export type McpPromptRecipe = {
  title: string
  prompt: string
}

export const DEV_MCP_ENDPOINT_STORAGE_KEY = 'exec-graph:dev-mcp-endpoint'

/**
 * 解析当前页面展示给 AI 客户端的 MCP 服务地址：
 * - 生产部署固定使用构建期 `VITE_MCP_ENDPOINT_URL` 或当前同源 `/mcp`，忽略任何本地自定义覆盖；
 * - 本地开发允许自定义覆盖（例如直连 `http://127.0.0.1:8080/mcp` 或局域网/内网穿透地址）。
 */
export function resolveMcpEndpointUrl(options: {
  isDev: boolean
  origin?: string
  envUrl?: string
  devOverride?: string
}): string {
  const fixedUrl = options.envUrl?.trim() || (options.origin ? `${options.origin}/mcp` : '/mcp')
  if (!options.isDev) return fixedUrl
  const override = options.devOverride?.trim()
  return override || fixedUrl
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

export const mcpToolGroups: McpToolGroup[] = [
  {
    title: '行动草稿与截图直传',
    subtitle: '随手把游玩、实验或观察写进待发布草稿，在网页只读确认后入库',
    tools: [
      { name: 'save_action_draft', summary: '保存或覆盖更新待发布的个人行动草稿（支持新建与编辑，最多 9 图）' },
      { name: 'create_image_upload', summary: '申请短效图片直传地址，本地原图直传零 Token 浪费' },
      { name: 'list_my_actions / get_action_detail', summary: '检索并阅读自己已发布的全部历史行动记录' },
    ],
  },
  {
    title: '检索全站与管理草稿/私有标签',
    subtitle: '让本地 AI 直接浏览引文图、问题规则、待发布草稿与你打过标签的观点',
    tools: [
      { name: 'list_mcp_drafts / delete_mcp_draft', summary: '查看或清理等待确认发布的行动/观点草稿' },
      { name: 'list_graphs / get_graph_detail', summary: '浏览或搜索引文图，查看图内问题与观点' },
      { name: 'search_expressions / get_expression_detail', summary: '按关键词、引文图或个人 #标签 检索与精读观点' },
      { name: 'set_expression_tags', summary: '为任意观点打上仅自己可见的私有标签（最多 5 个）' },
    ],
  },
  {
    title: '观点草稿、问题与引文图',
    subtitle: '观点由本地 AI 自核验问题规则并写入草稿确认发布；图与问题支持直接创建编辑',
    tools: [
      { name: 'save_expression_draft', summary: '基于行动与跨图引用保存或更新观点草稿，附本地 AI 规则核验说明' },
      { name: 'list_problems / get_problem_detail', summary: '读取问题的回应规则与合规回答列表' },
      { name: 'create_problem / update_problem / create_graph', summary: '直接创建或修改问题与引文图（网页端同样保留直接编辑弹窗）' },
    ],
  },
]

export const mcpPromptRecipes: McpPromptRecipe[] = [
  {
    title: '随手扔一条游戏/生活观察存成行动草稿',
    prompt: '帮我把这段刚发生的体验用 save_action_draft 存成引序行动草稿，保留原话里的具体细节不要拔高：「刚才玩原神发现站在斜坡边缘时，角色脚部会贴合地形弯曲膝盖找平衡……」',
  },
  {
    title: '把本地截图直传并挂到行动草稿上',
    prompt: '请先调用 create_image_upload 申请直传地址，把我刚发给你的这 2 张游戏截图传上去，再把拿到的 assetUuid 用 save_action_draft 挂到我刚那条行动草稿里。',
  },
  {
    title: '跨行动整合观点草稿并自核验问题规则',
    prompt: '先调用 list_my_actions 翻一下我最近关于原神细节的几条行动，再看下目标引文图里有没有相关问题（get_problem_detail）和可引用的观点；帮我整合出一篇平实、有活人细节的观点，自己核验问题规则并写清 problemRuleFeedback 后调用 save_expression_draft 存好草稿，我到网页预览一眼再点发布。',
  },
]
