import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, Copy, KeyRound, Plug, Plus, ShieldAlert, Sparkles, Terminal, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import {
  createMcpToken,
  mcpKeys,
  readMcpTokens,
  revokeMcpToken,
  type CreateMcpTokenResult,
  type McpTokenView,
} from '../../entities/mcp/api/mcp'
import { formatFullPublicationTime, formatPublicationTime } from '../../shared/lib/date'
import { Dialog } from '../../shared/ui/dialog/Dialog'
import { ListSkeleton } from '../../shared/ui/ListSkeleton'
import { buildMcpClientConfigJson, mcpPromptRecipes, mcpToolGroups } from './mcpGuideData'

type McpHubPanelProps = {
  userUuid: string
  active?: boolean
}

/** 独立「MCP 接入」配置页：专注提供远程地址、个人访问令牌管理、一键客户端配置 JSON 与示范话术。 */
export function McpHubPanel({ userUuid, active = true }: McpHubPanelProps) {
  const client = useQueryClient()
  const [tokenName, setTokenName] = useState('')
  const [freshToken, setFreshToken] = useState<CreateMcpTokenResult | null>(null)
  const [copiedKey, setCopiedKey] = useState('')
  const [revokeTarget, setRevokeTarget] = useState<McpTokenView | null>(null)

  const endpointUrl = useMemo(() => {
    if (typeof window === 'undefined') return '/mcp'
    return `${window.location.origin}/mcp`
  }, [])

  const tokensQuery = useQuery({
    queryKey: mcpKeys.tokens(userUuid),
    queryFn: ({ signal }) => readMcpTokens(signal),
    enabled: active && Boolean(userUuid),
  })

  const createMutation = useMutation({
    mutationFn: (name: string) => createMcpToken(name),
    onSuccess(created) {
      setFreshToken(created)
      setTokenName('')
      void client.invalidateQueries({ queryKey: mcpKeys.tokens(userUuid) })
    },
  })

  const revokeMutation = useMutation({
    mutationFn: (tokenUuid: string) => revokeMcpToken(tokenUuid),
    onSuccess() {
      if (revokeTarget && freshToken?.token.uuid === revokeTarget.uuid) {
        setFreshToken(null)
      }
      setRevokeTarget(null)
      void client.invalidateQueries({ queryKey: mcpKeys.tokens(userUuid) })
    },
  })

  const configJson = useMemo(
    () => buildMcpClientConfigJson(endpointUrl, freshToken?.value),
    [endpointUrl, freshToken?.value],
  )

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopiedKey(key)
      window.setTimeout(() => {
        setCopiedKey((curr) => (curr === key ? '' : curr))
      }, 1800)
    } catch {
      // 忽略剪贴板受限场景，用户仍可手动选中复制。
    }
  }

  const handleCreate = (event: React.FormEvent) => {
    event.preventDefault()
    if (createMutation.isPending) return
    createMutation.mutate(tokenName.trim() || '我的电脑客户端')
  }

  const tokens = tokensQuery.data ?? []

  return (
    <section className="flex min-h-0 flex-1 flex-col overflow-y-clip max-[800px]:overflow-visible">
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain list-scroll py-5 pb-12 max-[800px]:mr-0 max-[800px]:pr-0">
        <div className="grid max-w-[820px] gap-5">
          {/* ── 卡片 1：远程 MCP 接入概览与一键配置 ── */}
          <div className="rounded-xl border border-line bg-surface p-5">
            <h2 className="inline-flex items-center gap-2 text-base font-semibold text-ink">
              <Plug size={17} className="text-signal" />
              在本地 AI 客户端直接整理行动与观点草稿
            </h2>
            <p className="mt-1.5 text-xs leading-6 text-muted">
              引序提供标准 Streamable HTTP MCP 接口。连上 Antigravity、WorkBuddy、Cherry Studio、Cursor 或 Claude Desktop 后，你只需在聊天框随手扔碎片与截图，由本地 AI 写入左侧「草稿」并完成问题规则自核验，确认无误后在网页一键发布。
            </p>

            <div className="mt-4 grid gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line/80 bg-paper px-3.5 py-2.5">
                <div className="min-w-0">
                  <div className="text-[11px] font-medium text-muted">远程 MCP 地址（Streamable HTTP）</div>
                  <code className="mt-0.5 block truncate text-xs font-medium text-ink">{endpointUrl}</code>
                </div>
                <button
                  type="button"
                  onClick={() => { void copyText('endpoint', endpointUrl) }}
                  className="quiet-button !h-8 !px-3 text-xs"
                >
                  {copiedKey === 'endpoint' ? <><Check size={13} className="text-emerald-600" />已复制</> : <><Copy size={13} />复制地址</>}
                </button>
              </div>

              <div className="rounded-lg border border-line/80 bg-paper p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-ink">
                    <Terminal size={13} className="text-signal" />
                    客户端配置 JSON
                    {freshToken ? (
                      <span className="rounded-full bg-signal-soft px-2 py-0.5 text-[11px] font-medium text-signal">
                        已自动填入新令牌
                      </span>
                    ) : (
                      <span className="text-[11px] font-normal text-muted">（在下方生成令牌后自动填入）</span>
                    )}
                  </span>
                  <button
                    type="button"
                    onClick={() => { void copyText('config', configJson) }}
                    className="quiet-button !h-7 !px-2.5 text-xs"
                  >
                    {copiedKey === 'config' ? <><Check size={12} className="text-emerald-600" />已复制 JSON</> : <><Copy size={12} />复制配置</>}
                  </button>
                </div>
                <pre className="mt-2.5 overflow-x-auto rounded-md border border-line/60 bg-surface p-3 text-xs leading-5 text-copy thin-scroll">
                  <code>{configJson}</code>
                </pre>
              </div>
            </div>
          </div>

          {/* ── 卡片 2：个人访问令牌（PAT）管理 ── */}
          <div className="rounded-xl border border-line bg-surface p-5">
            <h2 className="inline-flex items-center gap-2 text-base font-semibold text-ink">
              <KeyRound size={16} className="text-signal" />
              个人访问令牌
            </h2>
            <p className="mt-1 text-xs leading-5 text-muted">
              令牌与你的当前账号绑定，支持按设备独立签发和随时吊销。服务端只保存哈希摘要，明文仅在生成当次显示。
            </p>

            <form className="mt-4 flex flex-wrap items-center gap-2.5" onSubmit={handleCreate}>
              <label className="min-w-[200px] flex-1">
                <span className="sr-only">令牌备注名称</span>
                <input
                  type="text"
                  maxLength={40}
                  value={tokenName}
                  onChange={(event) => setTokenName(event.target.value)}
                  placeholder="输入客户端备注（如 Mac WorkBuddy / Cherry Studio）"
                  className="h-9 w-full rounded-lg border border-line bg-paper px-3 text-sm text-ink placeholder:text-muted/70 focus:border-signal focus:outline-none"
                />
              </label>
              <button type="submit" disabled={createMutation.isPending} className="pill-action-button !h-9 !px-4">
                <Plus size={14} />
                {createMutation.isPending ? '生成中…' : '生成新令牌'}
              </button>
            </form>

            {createMutation.isError && (
              <p className="mt-2.5 text-xs text-coral">
                {createMutation.error instanceof Error ? createMutation.error.message : '生成令牌失败，请重试'}
              </p>
            )}

            {freshToken && (
              <div className="mt-4 rounded-lg border border-signal/35 bg-signal-soft/55 p-3.5" data-mcp-fresh-token>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-signal">
                    <ShieldAlert size={14} />
                    令牌「{freshToken.token.name}」已生成（请立即复制，刷新页面后不再显示明文）
                  </span>
                  <button type="button" onClick={() => { void copyText('token', freshToken.value) }} className="quiet-button !h-7 !px-2.5 text-xs">
                    {copiedKey === 'token' ? <><Check size={12} className="text-emerald-600" />已复制令牌</> : <><Copy size={12} />复制令牌</>}
                  </button>
                </div>
                <code className="mt-2 block break-all rounded-md border border-signal/20 bg-surface px-3 py-2 text-xs font-medium text-ink">
                  {freshToken.value}
                </code>
              </div>
            )}

            <div className="mt-4 border-t border-line/70 pt-4">
              {tokensQuery.isLoading ? (
                <ListSkeleton rows={2} />
              ) : tokensQuery.isError ? (
                <div className="flex items-center justify-between rounded-lg border border-line/70 bg-paper px-4 py-3 text-xs text-muted">
                  <span>{tokensQuery.error instanceof Error ? tokensQuery.error.message : '令牌列表加载失败'}</span>
                  <button type="button" className="quiet-button !h-7 !px-2.5 text-xs" onClick={() => { void tokensQuery.refetch() }}>重试</button>
                </div>
              ) : tokens.length === 0 ? (
                <p className="text-xs leading-6 text-muted">
                  还没有生成过访问令牌。点击上方「生成新令牌」后，复制配置 JSON 粘贴到你的本地 AI 客户端即可开始使用。
                </p>
              ) : (
                <ul className="divide-y divide-line/60">
                  {tokens.map((item) => (
                    <li key={item.uuid} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-medium text-ink">{item.name}</span>
                          <code className="rounded bg-soft px-1.5 py-0.5 text-[11px] text-muted">{item.tokenPrefix}••••</code>
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
                          <span title={formatFullPublicationTime(item.createdAt)}>创建于 {formatPublicationTime(item.createdAt)}</span>
                          <span>{item.lastUsedAt ? `最近调用 ${formatPublicationTime(item.lastUsedAt)}` : '尚未调用'}</span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setRevokeTarget(item)}
                        disabled={revokeMutation.isPending}
                        className="quiet-button !h-8 !px-2.5 text-xs text-muted hover:border-coral/40 hover:bg-coral/8 hover:text-coral"
                      >
                        <Trash2 size={13} />
                        吊销
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          {/* ── 卡片 3：内置 MCP 工具清单与示范话术 ── */}
          <div className="rounded-xl border border-line bg-surface p-5">
            <h2 className="text-base font-semibold text-ink">已开放的引序 MCP 工具</h2>
            <p className="mt-1 text-xs leading-5 text-muted">
              行动与观点统一先进入左侧「草稿」箱只读确认；引文图与问题保留直接创建编辑。
            </p>
            <div className="mt-4 grid gap-3">
              {mcpToolGroups.map((group) => (
                <div key={group.title} className="rounded-lg border border-line/70 bg-paper p-3.5">
                  <div className="text-xs font-semibold text-ink">{group.title}</div>
                  <p className="mt-0.5 text-[11px] leading-5 text-muted">{group.subtitle}</p>
                  <ul className="mt-2.5 grid gap-1.5">
                    {group.tools.map((tool) => (
                      <li key={tool.name} className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-xs leading-5">
                        <code className="shrink-0 rounded bg-soft px-1.5 py-0.5 text-[11px] font-medium text-signal">{tool.name}</code>
                        <span className="text-copy">{tool.summary}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-line bg-surface p-5">
            <h2 className="inline-flex items-center gap-2 text-base font-semibold text-ink">
              <Sparkles size={16} className="text-signal" />
              推荐对话示范
            </h2>
            <div className="mt-3.5 grid gap-3">
              {mcpPromptRecipes.map((recipe, idx) => {
                const key = `recipe-${idx}`
                return (
                  <div key={recipe.title} className="rounded-lg border border-line/70 bg-paper p-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-ink">{recipe.title}</span>
                      <button type="button" onClick={() => { void copyText(key, recipe.prompt) }} className="quiet-button !h-7 !px-2.5 text-xs">
                        {copiedKey === key ? <><Check size={12} className="text-emerald-600" />已复制</> : <><Copy size={12} />复制示例</>}
                      </button>
                    </div>
                    <p className="mt-2 text-xs leading-6 text-copy">{recipe.prompt}</p>
                  </div>
                )
              })}
            </div>
          </div>
        </div>
      </div>

      {revokeTarget && (
        <Dialog
          open={Boolean(revokeTarget)}
          onOpenChange={(open) => { if (!open && !revokeMutation.isPending) setRevokeTarget(null) }}
          eyebrow="吊销令牌"
          title="确认吊销这枚访问令牌？"
          description={`吊销「${revokeTarget.name}」后，使用该令牌的本地 AI 客户端将立刻失去连接，无法恢复。`}
          className="w-[min(100%-32px,420px)]"
        >
          <p className="mt-3 text-sm leading-6 text-copy">
            吊销「{revokeTarget.name}」后，使用该令牌的本地 AI 客户端将立刻失去连接，无法恢复。
          </p>
          <div className="mt-5 flex justify-end gap-2">
            <button type="button" className="quiet-button" disabled={revokeMutation.isPending} onClick={() => setRevokeTarget(null)}>取消</button>
            <button type="button" className="primary-button bg-coral hover:bg-coral/90" disabled={revokeMutation.isPending} onClick={() => revokeMutation.mutate(revokeTarget.uuid)}>
              {revokeMutation.isPending ? '吊销中…' : '确认吊销'}
            </button>
          </div>
        </Dialog>
      )}
    </section>
  )
}
