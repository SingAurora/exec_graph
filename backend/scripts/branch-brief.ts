#!/usr/bin/env bun
/**
 * 分支推理 brief：把一张行动图里的当前分支整理成按“本人/他人行动、
 * 表达来源、约定来源、直接引用判定”分组的结构化上下文。
 *
 * 用法：
 *   bun backend/scripts/branch-brief.ts --file graph.json --node <uuid> [--actor <uuid>] [--json]
 *   cat graph.json | bun backend/scripts/branch-brief.ts --node <uuid>
 *
 * graph.json 可以是 /api/commands/actions/context/getInfo 的完整响应，
 * 也可以直接是 data 数组。
 */

type ReferenceAssessment = {
  sourceUuid: string
  complies: boolean
  exceptionReason?: string
}

type GraphNode = {
  uuid: string
  graphUuid: string
  number: number
  authorUuid: string
  createdAt?: string
  author?: { name?: string }
  title?: string
  objectiveMarkdown?: string
  markdown?: string
  expressionMarkdown?: string
  agreementMarkdown?: string
  expressionSourceNodeUuid?: string
  parentUuid?: string
  mergedParentUuids?: string[]
  referenceAgreements?: ReferenceAssessment[]
}

type BriefNode = {
  uuid: string
  number: number
  authorUuid: string
  authorName: string
  title: string
  objective: string
  expression: string
  agreement: string
  expressionSourceUuid?: string
  agreementSourceUuid?: string
}

type BriefReference = {
  sourceUuid: string
  sourceNumber: number
  sourceAuthor: string
  kind: 'primary' | 'merged'
  agreement: string
  status: 'satisfied' | 'exception' | 'unrestricted'
  reason?: string
}

type BriefResolution = {
  query: string
  matchedBy: 'uuid' | 'number' | 'uuid-prefix' | 'recent'
  exists: true
}

type Brief = {
  resolution: BriefResolution
  recentTips: BriefNode[]
  target: BriefNode
  actorUuid: string
  actorName: string
  scope: BriefNode[]
  mine: BriefNode[]
  others: BriefNode[]
  expressions: Array<{ markdown: string; source: BriefNode; usedBy: BriefNode[] }>
  agreements: Array<{ markdown: string; source: BriefNode; usedBy: BriefNode[] }>
  references: BriefReference[]
  warnings: string[]
}

function authorName(node: GraphNode): string {
  return node.author?.name?.trim() || node.authorUuid
}

function objective(node: GraphNode): string {
  return (node.objectiveMarkdown ?? node.markdown ?? '').trim()
}

function expression(node: GraphNode): string {
  return (node.expressionMarkdown ?? '').trim()
}

function agreement(node: GraphNode): string {
  return (node.agreementMarkdown ?? '').trim()
}

function parents(node: GraphNode): string[] {
  return [...new Set([...(node.parentUuid ? [node.parentUuid] : []), ...(node.mergedParentUuids ?? [])])]
    .filter((id) => id !== node.uuid)
}

function scopeOf(byId: Map<string, GraphNode>, target: GraphNode): GraphNode[] {
  const included = new Set<string>()
  const pending = [target.uuid]
  while (pending.length) {
    const id = pending.pop()!
    const node = byId.get(id)
    if (!node || included.has(id)) continue
    included.add(id)
    pending.push(...parents(node))
  }
  return [...included].map((id) => byId.get(id)!).sort((a, b) => a.number - b.number)
}

function resolveNode(nodes: GraphNode[], reference: string): { node: GraphNode; matchedBy: BriefResolution['matchedBy'] } {
  const query = reference.trim()
  if (!query) throw new Error('节点标识为空')
  const byId = nodes.find((node) => node.uuid === query)
  if (byId) return { node: byId, matchedBy: 'uuid' }
  const number = query.replace(/^#/, '')
  if (/^\d+$/.test(number)) {
    const byNumber = nodes.find((node) => node.number === Number(number))
    if (byNumber) return { node: byNumber, matchedBy: 'number' }
  }
  if (query.length >= 8) {
    const matches = nodes.filter((node) => node.uuid.startsWith(query))
    if (matches.length === 1) return { node: matches[0], matchedBy: 'uuid-prefix' }
    if (matches.length > 1) throw new Error(`节点前缀命中 ${matches.length} 个，请提供更长的 UUID：${query}`)
  }
  throw new Error(`节点不存在：${query}`)
}

function actionableNodes(nodes: GraphNode[]): GraphNode[] {
  const referenced = new Set(nodes.flatMap((node) => parents(node)))
  return nodes
    .filter((node) => !referenced.has(node.uuid))
    .sort((a, b) => (Date.parse(b.createdAt ?? '') || 0) - (Date.parse(a.createdAt ?? '') || 0) || b.number - a.number)
}

function recentTip(nodes: GraphNode[]): { node: GraphNode; matchedBy: BriefResolution['matchedBy'] } {
  const tips = actionableNodes(nodes)
  const fallback = [...nodes].sort((a, b) => (Date.parse(b.createdAt ?? '') || 0) - (Date.parse(a.createdAt ?? '') || 0) || b.number - a.number)[0]
  const node = tips[0] ?? fallback
  if (!node) throw new Error('图中没有节点')
  return { node, matchedBy: 'recent' }
}

function briefNode(node: GraphNode, byId: Map<string, GraphNode>): BriefNode {
  const expressionSource = node.expressionSourceNodeUuid
    ? byId.get(node.expressionSourceNodeUuid)
    : undefined
  const expressionSourceUuid = expressionSource?.uuid ?? (expression(node) ? node.uuid : undefined)
  return {
    uuid: node.uuid,
    number: node.number,
    authorUuid: node.authorUuid,
    authorName: authorName(node),
    title: (node.title ?? '').trim(),
    objective: objective(node),
    expression: expression(node),
    agreement: agreement(node),
    expressionSourceUuid,
    agreementSourceUuid: agreementSourceUuid(node, byId),
  }
}

/** 约定只沿主要承接链继承；用相邻节点的有效约定判断实际来源。 */
function agreementSourceUuid(node: GraphNode, byId: Map<string, GraphNode>): string | undefined {
  const currentText = agreement(node)
  if (!currentText) return undefined
  let current: GraphNode | undefined = node
  const visited = new Set<string>()
  while (current && !visited.has(current.uuid)) {
    visited.add(current.uuid)
    const parent = current.parentUuid ? byId.get(current.parentUuid) : undefined
    if (!parent || parent.graphUuid !== current.graphUuid || agreement(parent) !== currentText) {
      return current.uuid
    }
    current = parent
  }
  return node.uuid
}

function uniqueDocuments(
  nodes: BriefNode[],
  key: 'expression' | 'agreement',
  sourceKey: 'expressionSourceUuid' | 'agreementSourceUuid',
  byUuid: Map<string, BriefNode>,
): Array<{ markdown: string; source: BriefNode; usedBy: BriefNode[] }> {
  const groups = new Map<string, { markdown: string; source: BriefNode; usedBy: BriefNode[] }>()
  for (const node of nodes) {
    const markdown = node[key]
    if (!markdown) continue
    const source = byUuid.get(node[sourceKey] ?? '') ?? node
    const groupKey = `${source.uuid}:${markdown}`
    const group = groups.get(groupKey) ?? { markdown, source, usedBy: [] }
    if (!group.usedBy.some((item) => item.uuid === node.uuid)) group.usedBy.push(node)
    groups.set(groupKey, group)
  }
  return [...groups.values()]
}

function buildReferences(target: GraphNode, byId: Map<string, GraphNode>): BriefReference[] {
  const assessments = new Map((target.referenceAgreements ?? []).map((item) => [item.sourceUuid, item]))
  const merged = new Set(target.mergedParentUuids ?? [])
  return parents(target).map((sourceUuid) => {
    const source = byId.get(sourceUuid)
    if (!source) throw new Error(`来源节点不存在：${sourceUuid}`)
    const sourceAgreement = agreement(source)
    const assessment = assessments.get(sourceUuid)
    const status = !sourceAgreement ? 'unrestricted' : assessment?.complies ? 'satisfied' : 'exception'
    const reason = status === 'exception'
      ? assessment?.exceptionReason?.trim() || '未能证明满足约定'
      : undefined
    return {
      sourceUuid,
      sourceNumber: source.number,
      sourceAuthor: authorName(source),
      kind: merged.has(sourceUuid) ? 'merged' : 'primary',
      agreement: sourceAgreement,
      status,
      reason,
    }
  })
}

export function buildBranchBrief(input: GraphNode[], targetReference?: string, actorUuid?: string): Brief {
  const byId = new Map(input.map((node) => [node.uuid, node]))
  const resolved = targetReference ? resolveNode(input, targetReference) : recentTip(input)
  const target = resolved.node
  const actor = actorUuid || target.authorUuid
  const actorNode = byId.get(actor) ?? [...byId.values()].find((node) => node.authorUuid === actor)
  const actorName = actorNode ? authorName(actorNode) : actor
  const scope = scopeOf(byId, target).map((node) => briefNode(node, byId))
  const byBriefUuid = new Map(scope.map((node) => [node.uuid, node]))
  const mine = scope.filter((node) => node.authorUuid === actor)
  const others = scope.filter((node) => node.authorUuid !== actor)
  const references = buildReferences(target, byId)
  const warnings: string[] = []
  if (!references.length) warnings.push('目标节点没有直接引用来源。')
  if (others.length) warnings.push(`分支包含 ${others.length} 个他人行动；推理时必须与本人行动分开。`)
  for (const reference of references) {
    if (reference.status === 'unrestricted') warnings.push(`#${reference.sourceNumber} 没有约定，按自动通过处理。`)
    if (reference.status === 'exception') warnings.push(`#${reference.sourceNumber} 的约定未证明满足：${reference.reason}`)
  }
  const missingSource = scope.find((node) => node.expression && node.expressionSourceUuid && !byBriefUuid.has(node.expressionSourceUuid))
  if (missingSource) warnings.push(`#${missingSource.number} 的表达来源不在当前分支范围内。`)

  return {
    resolution: { query: targetReference ?? 'recent', matchedBy: resolved.matchedBy, exists: true },
    recentTips: actionableNodes(input).slice(0, 5).map((node) => briefNode(node, byId)),
    target: briefNode(target, byId),
    actorUuid: actor,
    actorName,
    scope,
    mine,
    others,
    expressions: uniqueDocuments(scope, 'expression', 'expressionSourceUuid', byBriefUuid),
    agreements: uniqueDocuments(scope, 'agreement', 'agreementSourceUuid', byBriefUuid),
    references,
    warnings,
  }
}

function clip(text: string, limit = 120): string {
  const clean = text.replace(/\s+/g, ' ').trim()
  return clean.length > limit ? `${clean.slice(0, limit)}…` : clean
}

export function renderBrief(brief: Brief): string {
  const lines: string[] = []
  lines.push('# 分支推理 Brief', '')
  const matchedBy = brief.resolution.matchedBy === 'recent' ? '自动选择最近可处理节点'
    : brief.resolution.matchedBy === 'number' ? '按节点编号'
      : brief.resolution.matchedBy === 'uuid-prefix' ? '按 UUID 前缀' : '按 UUID'
  lines.push('## 定位')
  lines.push(`- 查询：${brief.resolution.query}`)
  lines.push(`- 命中：#${brief.target.number}（${matchedBy}）`)
  lines.push('- 存在：是')
  lines.push(`- 作者：${brief.target.authorName}`)
  lines.push(`- 内容：${clip(brief.target.objective) || '（无行动正文）'}`)
  lines.push(`- 表达：${clip(brief.target.expression) || '（无表达）'}`)
  lines.push(`- 约定：${clip(brief.target.agreement) || '（无约定）'}`, '')

  lines.push('## 最近可处理节点')
  if (!brief.recentTips.length) lines.push('- 无')
  for (const node of brief.recentTips) lines.push(`- #${node.number} ${node.authorName}：${clip(node.objective)}`)
  lines.push('', `目标：#${brief.target.number}「${brief.target.title || '未命名'}」`)
  lines.push(`目标作者：${brief.target.authorName}`)
  lines.push(`推理视角：${brief.actorName}`)
  lines.push(`分支范围：${brief.scope.length} 个节点（${brief.mine.length} 个本人行动，${brief.others.length} 个他人行动）`, '')

  lines.push('## 本人行动')
  if (!brief.mine.length) lines.push('- 无')
  for (const node of brief.mine) lines.push(`- #${node.number} ${clip(node.objective) || '（无行动正文）'}`)
  lines.push('', '## 他人行动')
  if (!brief.others.length) lines.push('- 无')
  for (const node of brief.others) lines.push(`- #${node.number} ${node.authorName}：${clip(node.objective) || '（无行动正文）'}`)

  lines.push('', '## 有效表达')
  if (!brief.expressions.length) lines.push('- 无')
  for (const item of brief.expressions) {
    lines.push(`- 来源 #${item.source.number}（${item.source.authorName}）：${clip(item.markdown, 180)}`)
    lines.push(`  使用节点：${item.usedBy.map((node) => `#${node.number}`).join('、')}`)
  }

  lines.push('', '## 有效约定')
  if (!brief.agreements.length) lines.push('- 无')
  for (const item of brief.agreements) {
    lines.push(`- 来源 #${item.source.number}（${item.source.authorName}）：${clip(item.markdown, 180)}`)
    lines.push(`  使用节点：${item.usedBy.map((node) => `#${node.number}`).join('、')}`)
  }

  lines.push('', '## 直接引用判定')
  if (!brief.references.length) lines.push('- 无')
  for (const reference of brief.references) {
    const mark = reference.status === 'exception' ? '×' : '✓'
    const reason = reference.status === 'exception' ? `（${reference.reason}）` : reference.status === 'unrestricted' ? '（无约定，自动通过）' : ''
    lines.push(`- ${mark} #${reference.sourceNumber}（${reference.sourceAuthor}，${reference.kind === 'primary' ? '承接' : '合入'}）${reason}`)
    if (reference.agreement) lines.push(`  约定：${clip(reference.agreement, 140)}`)
  }

  lines.push('', '## 推理提示')
  if (!brief.warnings.length) lines.push('- 无')
  for (const warning of brief.warnings) lines.push(`- ${warning}`)

  return `${lines.join('\n')}\n`
}

function parseArgs(argv: string[]): { file?: string; node?: string; actor?: string; json: boolean } {
  const args: { file?: string; node?: string; actor?: string; json: boolean } = { json: false }
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index]
    if (arg === '--json') args.json = true
    else if (arg === '--file') args.file = argv[++index]
    else if (arg === '--node') args.node = argv[++index]
    else if (arg === '--actor') args.actor = argv[++index]
    else if (arg === '--help' || arg === '-h') {
      console.log('用法：bun backend/scripts/branch-brief.ts [--node <uuid|#编号>] [--file graph.json] [--actor <uuid>] [--json]')
      process.exit(0)
    } else {
      throw new Error(`未知参数：${arg}`)
    }
  }
  return args
}

async function readInput(file?: string): Promise<GraphNode[]> {
  const raw = file ? await Bun.file(file).text() : await new Response(Bun.stdin.stream()).text()
  const parsed = JSON.parse(raw) as GraphNode[] | { data?: GraphNode[] }
  const nodes = Array.isArray(parsed) ? parsed : parsed.data
  if (!Array.isArray(nodes)) throw new Error('输入必须是行动数组，或包含 data 数组的 API 响应')
  return nodes
}

if (import.meta.main) {
  try {
    const args = parseArgs(process.argv.slice(2))
    const brief = buildBranchBrief(await readInput(args.file), args.node, args.actor)
    process.stdout.write(args.json ? `${JSON.stringify(brief, null, 2)}\n` : renderBrief(brief))
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error))
    process.exit(1)
  }
}
