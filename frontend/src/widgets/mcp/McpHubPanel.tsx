import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, ChevronDown, Copy, Footprints, KeyRound, Lightbulb, RefreshCw, Search, Sparkles, Waypoints } from 'lucide-react'
import { useMemo, useState, useSyncExternalStore } from 'react'
import { mcpKeys, readMcpToken, resetMcpToken } from '../../entities/mcp/api/mcp'
import {
  readCustomBackendOrigin,
  resolveMcpEndpointUrl,
  subscribeBackendOrigin,
} from '../../shared/api/backend-origin'
import { formatFullPublicationTime, formatPublicationTime } from '../../shared/lib/date'
import { Dialog } from '../../shared/ui/dialog/Dialog'
import { ListSkeleton } from '../../shared/ui/ListSkeleton'
import {
  buildMcpClientConfigJson,
  maskMcpToken,
  mcpCapabilityCards,
  mcpPromptRecipes,
  mcpRawTools,
  type McpCapabilityId,
} from './mcpGuideData'

const CAPABILITY_ICON: Record<McpCapabilityId, typeof Footprints> = {
  action: Footprints,
  expression: Lightbulb,
  search: Search,
  'graph-problem': Waypoints,
}

type McpHubPanelProps = {
  userUuid: string
  active?: boolean
}

/** 独立「MCP 接入」配置页：提供单账号可复用访问令牌（一键复制含令牌 JSON 或按项复制、低频重置）、工具清单与示范话术。 */
export function McpHubPanel({ userUuid, active = true }: McpHubPanelProps) {
  const client = useQueryClient()
  const [confirmResetOpen, setConfirmResetOpen] = useState(false)
  const [justReset, setJustReset] = useState(false)
  const [showRawTools, setShowRawTools] = useState(false)
  const [copiedKey, setCopiedKey] = useState('')
  const customBackendOrigin = useSyncExternalStore(subscribeBackendOrigin, readCustomBackendOrigin, () => '')

  const endpointUrl = useMemo(() => {
    const fallbackOrigin = typeof window === 'undefined' ? '' : window.location.origin
    return customBackendOrigin ? `${customBackendOrigin}/mcp` : resolveMcpEndpointUrl(fallbackOrigin)
  }, [customBackendOrigin])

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
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="inline-flex items-center gap-2 text-base font-semibold text-ink">
                  <KeyRound size={16} className="text-signal" />
                  个人访问令牌
                </h2>
                <p className="mt-1 text-xs leading-5 text-muted">
                  每个账号配有一枚长期有效的访问令牌，一键复制配置即可接入本地 AI 客户端。
                </p>
              </div>
              <button
                type="button"
                onClick={() => { void copyText('config', configJson) }}
                disabled={tokenQuery.isLoading || !hasCopyableValue}
                className="pill-action-button !h-8 !px-3.5 text-xs"
                title={
                  hasCopyableValue
                    ? '一键复制包含当前 MCP 地址与访问令牌的完整 JSON 配置，可直接粘贴到 AI 客户端'
                    : '当前旧令牌未保存明文，请先点击下方「重置令牌」后再复制含令牌的 JSON 配置'
                }
              >
                {copiedKey === 'config' ? <><Check size={13} />已复制（含令牌）</> : <><Copy size={13} />复制 JSON 配置</>}
              </button>
            </div>

            {/* 合并的 MCP 地址与访问令牌信息条 */}
            <div className="mt-4 divide-y divide-line/60 rounded-lg border border-line/70 bg-paper" data-mcp-token-box>
              <div className="flex items-center justify-between gap-2 px-3.5 py-2.5">
                <div className="flex min-w-0 items-center gap-2.5 text-xs">
                  <span className="w-14 shrink-0 text-muted">MCP 地址</span>
                  <code className="truncate font-medium text-ink">{endpointUrl}</code>
                  {customBackendOrigin && (
                    <span className="shrink-0 rounded bg-signal-soft px-1.5 py-0.5 text-[10px] font-medium text-signal">
                      自定义后端
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => { void copyText('endpoint', endpointUrl) }}
                  title={copiedKey === 'endpoint' ? '已复制 MCP 地址' : '复制 MCP 地址'}
                  className="inline-grid size-7 shrink-0 cursor-pointer place-items-center rounded-md border border-transparent bg-transparent text-muted transition-colors hover:border-line hover:bg-surface hover:text-ink"
                >
                  {copiedKey === 'endpoint' ? <Check size={14} className="text-emerald-600" /> : <Copy size={14} />}
                </button>
              </div>

              <div className="px-3.5 py-2.5">
                {tokenQuery.isLoading ? (
                  <ListSkeleton rows={1} />
                ) : tokenQuery.isError ? (
                  <div className="flex items-center justify-between gap-2 text-xs text-muted">
                    <span>{tokenQuery.error instanceof Error ? tokenQuery.error.message : '访问令牌加载失败'}</span>
                    <button type="button" className="quiet-button !h-7 !px-2.5 text-xs" onClick={() => { void tokenQuery.refetch() }}>重试</button>
                  </div>
                ) : token ? (
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2.5 text-xs">
                        <span className="w-14 shrink-0 text-muted">访问令牌</span>
                        <code className="truncate font-medium text-ink">
                          {maskMcpToken(token.value, token.tokenPrefix)}
                        </code>
                      </div>
                      {hasCopyableValue && (
                        <button
                          type="button"
                          onClick={() => { void copyText('token', token.value) }}
                          title={copiedKey === 'token' ? '已复制访问令牌' : '复制访问令牌'}
                          className="inline-grid size-7 shrink-0 cursor-pointer place-items-center rounded-md border border-transparent bg-transparent text-muted transition-colors hover:border-line hover:bg-surface hover:text-ink"
                        >
                          {copiedKey === 'token' ? <Check size={14} className="text-emerald-600" /> : <Copy size={14} />}
                        </button>
                      )}
                    </div>
                    {!hasCopyableValue && (
                      <p className="mt-2 pl-[66px] text-xs leading-5 text-signal">
                        当前生效的令牌签发于旧版本（未保留明文，原客户端可继续使用）；点击下方「重置令牌」即可生成支持一键复制的新令牌。
                      </p>
                    )}
                  </div>
                ) : null}
              </div>
            </div>

            {justReset && (
              <p className="mt-2.5 text-xs text-emerald-700 dark:text-emerald-400">
                已重置为新令牌，原有令牌已立即失效；请同步更新本地 AI 客户端配置。
              </p>
            )}

            {resetMutation.isError && (
              <p className="mt-2.5 text-xs text-coral">
                {resetMutation.error instanceof Error ? resetMutation.error.message : '重置令牌失败，请重试'}
              </p>
            )}

            {token && (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]">
                  <span title={formatFullPublicationTime(token.createdAt)}>签发于 {formatPublicationTime(token.createdAt)}</span>
                  <span>{token.lastUsedAt ? `最近调用 ${formatPublicationTime(token.lastUsedAt)}` : '尚未调用'}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setConfirmResetOpen(true)}
                  disabled={resetMutation.isPending}
                  className="inline-flex cursor-pointer items-center gap-1 border-0 bg-transparent p-0 text-xs text-muted transition-colors hover:text-coral disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <RefreshCw size={12} />
                  重置令牌
                </button>
              </div>
            )}
          </div>

          {/* ── 卡片 2：人话能力卡片 + 可折叠原始工具列表 ── */}
          <div className="rounded-xl border border-line bg-surface p-5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-ink">连上后，本地 AI 可以帮你做什么</h2>
                <p className="mt-1 text-xs leading-5 text-muted">
                  核心是拉取你与他人的行动、观点与引用关系，帮你看清对方做过什么、找到彼此可以交流之处；写入行动和观点先存「草稿」确认发布，引文图与问题直接生效。
                </p>
              </div>
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {mcpCapabilityCards.map((card) => {
                const Icon = CAPABILITY_ICON[card.id]
                return (
                  <div key={card.id} className="rounded-lg border border-line/70 bg-paper p-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink">
                        <Icon size={15} className="text-signal" />
                        {card.title}
                      </span>
                      <span className="rounded bg-soft px-1.5 py-0.5 text-[10px] font-medium text-muted">
                        {card.badge}
                      </span>
                    </div>
                    <ul className="mt-2.5 grid gap-1.5 text-xs leading-5 text-copy">
                      {card.points.map((point) => (
                        <li key={point} className="flex items-start gap-1.5">
                          <span className="mt-2 size-1 shrink-0 rounded-full bg-signal/60" />
                          <span>{point}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )
              })}
            </div>

            <div className="mt-3.5 border-t border-line/60 pt-3">
              <button
                type="button"
                onClick={() => setShowRawTools((prev) => !prev)}
                className="inline-flex cursor-pointer items-center gap-1 border-0 bg-transparent p-0 text-xs text-muted transition-colors hover:text-ink"
              >
                <ChevronDown size={14} className={`transition-transform ${showRawTools ? 'rotate-180' : ''}`} />
                {showRawTools ? '收起原始工具列表' : `查看原始 MCP 工具列表（共 ${mcpRawTools.length} 个）`}
              </button>

              {showRawTools && (
                <div className="mt-3 overflow-x-auto rounded-lg border border-line/70 bg-paper">
                  <ul className="divide-y divide-line/50">
                    {mcpRawTools.map((tool) => (
                      <li key={tool.name} className="grid grid-cols-[minmax(160px,auto)_1fr] items-baseline gap-x-3 gap-y-0.5 px-3 py-2 text-xs max-[560px]:grid-cols-1">
                        <code className="font-medium text-signal">{tool.name}</code>
                        <span className="text-copy">{tool.summary}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>

          {/* ── 卡片 3：新手上手对话示范 ── */}
          <div className="rounded-xl border border-line bg-surface p-5">
            <h2 className="inline-flex items-center gap-2 text-base font-semibold text-ink">
              <Sparkles size={16} className="text-signal" />
              快速上手：你可以这样对 AI 说
            </h2>
            <p className="mt-1 text-xs leading-5 text-muted">
              复制任意一句发给已连接引序的本地 AI 即可，方括号 [ ] 里的内容可按你的主题替换。
            </p>
            <div className="mt-4 grid gap-3">
              {mcpPromptRecipes.map((recipe, idx) => {
                const key = `recipe-${idx}`
                return (
                  <div key={recipe.step} className="rounded-lg border border-line/70 bg-paper p-3.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="inline-grid h-5 w-6 shrink-0 place-items-center rounded bg-signal-soft font-mono text-[11px] font-semibold text-signal">
                            {recipe.step}
                          </span>
                          <span className="text-xs font-semibold text-ink">{recipe.title}</span>
                        </div>
                        <p className="mt-1 text-[11px] leading-5 text-muted">{recipe.hint}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => { void copyText(key, recipe.prompt) }}
                        title={copiedKey === key ? '已复制话术' : '复制话术'}
                        className="inline-grid size-7 shrink-0 cursor-pointer place-items-center rounded-md border border-transparent bg-transparent text-muted transition-colors hover:border-line hover:bg-surface hover:text-ink"
                      >
                        {copiedKey === key ? <Check size={14} className="text-emerald-600" /> : <Copy size={14} />}
                      </button>
                    </div>
                    <p className="mt-2 rounded-md border border-line/50 bg-surface px-3 py-2 text-xs leading-6 text-copy">
                      {recipe.prompt}
                    </p>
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
