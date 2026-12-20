import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, Copy, Eye, EyeOff, KeyRound, RefreshCw, RotateCcw, Sparkles } from 'lucide-react'
import { useMemo, useState } from 'react'
import { mcpKeys, readMcpToken, resetMcpToken } from '../../entities/mcp/api/mcp'
import { formatFullPublicationTime, formatPublicationTime } from '../../shared/lib/date'
import { Dialog } from '../../shared/ui/dialog/Dialog'
import { ListSkeleton } from '../../shared/ui/ListSkeleton'
import {
  buildMcpClientConfigJson,
  DEV_MCP_ENDPOINT_STORAGE_KEY,
  maskMcpToken,
  mcpPromptRecipes,
  mcpToolGroups,
  resolveMcpEndpointUrl,
} from './mcpGuideData'

const IS_DEV = import.meta.env.DEV
const ENV_MCP_ENDPOINT_URL = (import.meta.env.VITE_MCP_ENDPOINT_URL as string | undefined) ?? ''

function readDevMcpOverride(): string {
  if (!IS_DEV || typeof window === 'undefined') return ''
  try {
    return window.localStorage.getItem(DEV_MCP_ENDPOINT_STORAGE_KEY) ?? ''
  } catch {
    return ''
  }
}

type McpHubPanelProps = {
  userUuid: string
  active?: boolean
}

/** 独立「MCP 接入」配置页：提供单账号可复用访问令牌（支持复制与一键重置）、连接信息、工具清单与示范话术。 */
export function McpHubPanel({ userUuid, active = true }: McpHubPanelProps) {
  const client = useQueryClient()
  const [revealToken, setRevealToken] = useState(false)
  const [confirmResetOpen, setConfirmResetOpen] = useState(false)
  const [justReset, setJustReset] = useState(false)
  const [copiedKey, setCopiedKey] = useState('')
  const [devEndpointOverride, setDevEndpointOverride] = useState<string>(readDevMcpOverride)

  const defaultEndpointUrl = useMemo(() => resolveMcpEndpointUrl({
    isDev: false,
    origin: typeof window === 'undefined' ? undefined : window.location.origin,
    envUrl: ENV_MCP_ENDPOINT_URL,
  }), [])

  const endpointUrl = useMemo(() => resolveMcpEndpointUrl({
    isDev: IS_DEV,
    origin: typeof window === 'undefined' ? undefined : window.location.origin,
    envUrl: ENV_MCP_ENDPOINT_URL,
    devOverride: devEndpointOverride,
  }), [devEndpointOverride])

  const updateDevEndpointOverride = (next: string) => {
    setDevEndpointOverride(next)
    if (!IS_DEV || typeof window === 'undefined') return
    try {
      const trimmed = next.trim()
      if (trimmed) window.localStorage.setItem(DEV_MCP_ENDPOINT_STORAGE_KEY, trimmed)
      else window.localStorage.removeItem(DEV_MCP_ENDPOINT_STORAGE_KEY)
    } catch {
      // 忽略本地存储受限场景
    }
  }

  const tokenQuery = useQuery({
    queryKey: mcpKeys.token(userUuid),
    queryFn: ({ signal }) => readMcpToken(signal),
    enabled: active && Boolean(userUuid),
  })

  const resetMutation = useMutation({
    mutationFn: () => resetMcpToken(),
    onSuccess(nextToken) {
      client.setQueryData(mcpKeys.token(userUuid), nextToken)
      setConfirmResetOpen(false)
      setJustReset(true)
    },
  })

  const token = tokenQuery.data
  const hasCopyableValue = Boolean(token?.value)

  const configJson = useMemo(
    () => buildMcpClientConfigJson(endpointUrl, token?.value),
    [endpointUrl, token?.value],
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

  return (
    <section className="flex min-h-0 flex-1 flex-col overflow-y-clip max-[800px]:overflow-visible">
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain list-scroll py-5 pb-12 max-[800px]:mr-0 max-[800px]:pr-0">
        <div className="grid max-w-[820px] gap-5">
          {/* ── 卡片 1：个人访问令牌与连接信息 ── */}
          <div className="rounded-xl border border-line bg-surface p-5">
            <h2 className="inline-flex items-center gap-2 text-base font-semibold text-ink">
              <KeyRound size={16} className="text-signal" />
              个人访问令牌
            </h2>
            <p className="mt-1 text-xs leading-5 text-muted">
              每个账号配有一枚长期有效的访问令牌，可随时复制填入本地 AI 客户端；如怀疑泄露可一键重置。
            </p>

            {/* 连接地址与快捷配置复制 */}
            <div className="mt-3.5 rounded-lg border border-line/70 bg-paper px-3.5 py-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2 text-xs">
                  <span className="shrink-0 text-muted">MCP 地址</span>
                  <code className="truncate font-medium text-ink">{endpointUrl}</code>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => { void copyText('endpoint', endpointUrl) }}
                    className="quiet-button !h-7 !px-2.5 text-xs"
                  >
                    {copiedKey === 'endpoint' ? <><Check size={12} className="text-emerald-600" />已复制地址</> : <><Copy size={12} />复制地址</>}
                  </button>
                  <button
                    type="button"
                    onClick={() => { void copyText('config', configJson) }}
                    className="quiet-button !h-7 !px-2.5 text-xs"
                    title="复制包含地址与令牌的标准 MCP JSON 配置，可直接粘贴到 Cursor、Claude Desktop 等客户端"
                  >
                    {copiedKey === 'config' ? <><Check size={12} className="text-emerald-600" />已复制 JSON</> : <><Copy size={12} />复制 JSON 配置</>}
                  </button>
                </div>
              </div>
              {IS_DEV && (
                <div className="mt-2.5 border-t border-line/60 pt-2.5" data-mcp-dev-endpoint>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label htmlFor="mcp-dev-endpoint-input" className="text-[11px] font-medium text-signal">
                      本地开发 · 自定义 MCP 服务器地址（仅开发模式可见，部署后固定）
                    </label>
                    {devEndpointOverride.trim() && (
                      <button
                        type="button"
                        onClick={() => updateDevEndpointOverride('')}
                        className="inline-flex cursor-pointer items-center gap-1 border-0 bg-transparent p-0 text-[11px] text-muted transition-colors hover:text-signal"
                      >
                        <RotateCcw size={11} />
                        恢复默认
                      </button>
                    )}
                  </div>
                  <input
                    id="mcp-dev-endpoint-input"
                    type="text"
                    value={devEndpointOverride}
                    onChange={(event) => updateDevEndpointOverride(event.target.value)}
                    placeholder={`默认：${defaultEndpointUrl}（可填如 http://127.0.0.1:8080/mcp）`}
                    className="mt-1.5 h-8 w-full rounded-md border border-line bg-surface px-2.5 text-xs text-ink placeholder:text-muted/70 focus:border-signal focus:outline-none"
                  />
                </div>
              )}
            </div>

            {/* 单令牌展示与操作 */}
            <div className="mt-3.5 rounded-lg border border-line/70 bg-paper p-3.5" data-mcp-token-box>
              {tokenQuery.isLoading ? (
                <ListSkeleton rows={1} />
              ) : tokenQuery.isError ? (
                <div className="flex items-center justify-between gap-2 text-xs text-muted">
                  <span>{tokenQuery.error instanceof Error ? tokenQuery.error.message : '访问令牌加载失败'}</span>
                  <button type="button" className="quiet-button !h-7 !px-2.5 text-xs" onClick={() => { void tokenQuery.refetch() }}>重试</button>
                </div>
              ) : token ? (
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex min-w-0 flex-1 items-center gap-2">
                      <span className="shrink-0 text-xs text-muted">访问令牌</span>
                      <code className="min-w-0 break-all rounded bg-surface px-2.5 py-1 text-xs font-medium text-ink border border-line/70">
                        {hasCopyableValue && revealToken
                          ? token.value
                          : maskMcpToken(token.value, token.tokenPrefix)}
                      </code>
                    </div>
                    <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                      {hasCopyableValue && (
                        <>
                          <button
                            type="button"
                            onClick={() => setRevealToken((prev) => !prev)}
                            className="quiet-button !h-7 !px-2 text-xs"
                            title={revealToken ? '隐藏明文令牌' : '显示明文令牌'}
                          >
                            {revealToken ? <EyeOff size={13} /> : <Eye size={13} />}
                            {revealToken ? '隐藏' : '显示'}
                          </button>
                          <button
                            type="button"
                            onClick={() => { void copyText('token', token.value) }}
                            className="pill-action-button !h-7 !px-3 text-xs"
                          >
                            {copiedKey === 'token' ? <><Check size={12} />已复制令牌</> : <><Copy size={12} />复制令牌</>}
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => setConfirmResetOpen(true)}
                        disabled={resetMutation.isPending}
                        className="quiet-button !h-7 !px-2.5 text-xs text-muted hover:border-coral/40 hover:bg-coral/8 hover:text-coral"
                      >
                        <RefreshCw size={12} />
                        重置令牌
                      </button>
                    </div>
                  </div>

                  {!hasCopyableValue && (
                    <p className="mt-2.5 text-xs leading-5 text-signal">
                      当前生效的令牌签发于旧版本（未保留明文，原客户端可继续正常使用）；如需随时查看或复制令牌，请点击右侧「重置令牌」生成新令牌。
                    </p>
                  )}

                  {justReset && (
                    <p className="mt-2 text-xs text-emerald-700 dark:text-emerald-400">
                      已重置为新令牌，原有令牌已立即失效；请记得同步更新本地 AI 客户端配置。
                    </p>
                  )}

                  {resetMutation.isError && (
                    <p className="mt-2 text-xs text-coral">
                      {resetMutation.error instanceof Error ? resetMutation.error.message : '重置令牌失败，请重试'}
                    </p>
                  )}

                  <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted">
                    <span title={formatFullPublicationTime(token.createdAt)}>签发于 {formatPublicationTime(token.createdAt)}</span>
                    <span>{token.lastUsedAt ? `最近调用 ${formatPublicationTime(token.lastUsedAt)}` : '尚未调用'}</span>
                  </div>
                </div>
              ) : null}
            </div>
          </div>

          {/* ── 卡片 2：内置 MCP 工具清单 ── */}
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

          {/* ── 卡片 3：推荐对话示范 ── */}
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

      {confirmResetOpen && (
        <Dialog
          open={confirmResetOpen}
          onOpenChange={(open) => { if (!open && !resetMutation.isPending) setConfirmResetOpen(false) }}
          eyebrow="重置令牌"
          title="确认重置个人访问令牌？"
          description="重置后将生成一枚新令牌，原有令牌会立刻失效，已连接的本地 AI 客户端需要更新为新令牌。"
          className="w-[min(100%-32px,420px)]"
        >
          <p className="mt-3 text-sm leading-6 text-copy">
            重置后将生成一枚新令牌，原有令牌会立刻失效，已连接的本地 AI 客户端需要更新为新令牌。
          </p>
          <div className="mt-5 flex justify-end gap-2">
            <button type="button" className="quiet-button" disabled={resetMutation.isPending} onClick={() => setConfirmResetOpen(false)}>取消</button>
            <button type="button" className="primary-button bg-coral hover:bg-coral/90" disabled={resetMutation.isPending} onClick={() => resetMutation.mutate()}>
              {resetMutation.isPending ? '重置中…' : '确认重置'}
            </button>
          </div>
        </Dialog>
      )}
    </section>
  )
}
