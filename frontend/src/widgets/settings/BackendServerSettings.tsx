import { useQueryClient } from '@tanstack/react-query'
import { Activity, CheckCircle2, RotateCcw, Server, XCircle } from 'lucide-react'
import { type FormEvent, useState, useSyncExternalStore } from 'react'
import {
  checkBackendHealth,
  normalizeBackendOrigin,
  readCustomBackendOrigin,
  subscribeBackendOrigin,
  writeCustomBackendOrigin,
  type BackendHealthResult,
} from '../../shared/api/backend-origin'
import { useToast } from '../../shared/ui/toast/useToast'

/** 仅测试账号可见的后端服务地址配置页：统一决定业务 API 基址与 MCP 服务地址。 */
export function BackendServerSettings() {
  const queryClient = useQueryClient()
  const { showToast } = useToast()
  const savedOrigin = useSyncExternalStore(subscribeBackendOrigin, readCustomBackendOrigin, () => '')
  const [syncedSaved, setSyncedSaved] = useState(savedOrigin)
  const [draft, setDraft] = useState(savedOrigin)
  if (syncedSaved !== savedOrigin) {
    setSyncedSaved(savedOrigin)
    setDraft(savedOrigin)
  }
  const [error, setError] = useState('')
  const [checking, setChecking] = useState(false)
  const [health, setHealth] = useState<BackendHealthResult | null>(null)

  const defaultOrigin = typeof window === 'undefined' ? '' : window.location.origin

  let previewOrigin = defaultOrigin
  let previewInvalid = false
  if (draft.trim()) {
    try {
      previewOrigin = normalizeBackendOrigin(draft)
    } catch {
      previewInvalid = true
    }
  }

  const dirty = draft.trim() !== savedOrigin

  const handleTest = async () => {
    setError('')
    setHealth(null)
    try {
      const normalized = normalizeBackendOrigin(draft)
      setChecking(true)
      const result = await checkBackendHealth(normalized)
      setHealth(result)
    } catch (err) {
      setError(err instanceof Error ? err.message : '后端地址格式无效')
    } finally {
      setChecking(false)
    }
  }

  const handleSave = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError('')
    try {
      const normalized = writeCustomBackendOrigin(draft)
      setDraft(normalized)
      setHealth(null)
      void queryClient.invalidateQueries()
      showToast({
        kind: 'info',
        message: normalized ? `已切换后端地址为 ${normalized}` : '已恢复为默认同源后端地址',
      })
    } catch (err) {
      setError(err instanceof Error ? err.message : '后端地址格式无效')
    }
  }

  const handleReset = () => {
    setError('')
    setHealth(null)
    writeCustomBackendOrigin('')
    setDraft('')
    void queryClient.invalidateQueries()
    showToast({ kind: 'info', message: '已恢复为默认同源后端地址' })
  }

  return (
    <div className="mt-7 grid grid-cols-[minmax(130px,1fr)_minmax(0,500px)] items-start gap-8 max-[720px]:grid-cols-1 max-[720px]:gap-5">
      <div>
        <h2 className="inline-flex items-center gap-1.5 text-base font-semibold text-ink">
          <Server size={16} className="text-signal" />
          服务配置
        </h2>
        <p className="mt-1.5 text-xs leading-5 text-muted">
          仅测试账号可见，保存在当前浏览器本地。配置后业务请求与 MCP 地址将统一指向该后端。
        </p>
      </div>

      <form className="grid gap-5" onSubmit={handleSave}>
        <label className="form-field">
          <span>后端地址</span>
          <input
            type="text"
            className="form-input"
            value={draft}
            onChange={(event) => {
              setDraft(event.target.value)
              if (error) setError('')
              if (health) setHealth(null)
            }}
            placeholder={`留空默认同源：${defaultOrigin || '当前站点'}（如 http://127.0.0.1:8080）`}
          />
          {error && <span className="text-xs text-coral">{error}</span>}
          <span className="text-xs leading-5 text-muted">
            只需填写协议、主机与端口（如 <code>http://127.0.0.1:8080</code>）；若粘贴了路径会自动归一化。
          </span>
        </label>

        {/* 派生地址实时预览 */}
        <div className="rounded-lg border border-line/80 bg-surface p-3.5 text-xs" data-backend-origin-preview>
          <div className="font-medium text-ink">生效地址预览</div>
          <dl className="mt-2.5 grid gap-2">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <dt className="text-muted">业务接口基址</dt>
              <dd className="min-w-0 truncate font-mono text-ink">
                {previewInvalid ? '地址格式无效' : `${previewOrigin || ''}/api/commands/...`}
              </dd>
            </div>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <dt className="text-muted">MCP 服务地址</dt>
              <dd className="min-w-0 truncate font-mono font-medium text-signal">
                {previewInvalid ? '地址格式无效' : `${previewOrigin || ''}/mcp`}
              </dd>
            </div>
          </dl>
        </div>

        {health && (
          <div
            className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs ${
              health.ok
                ? 'border-emerald-500/30 bg-emerald-500/8 text-emerald-700 dark:text-emerald-400'
                : 'border-coral/35 bg-coral/8 text-coral'
            }`}
          >
            {health.ok ? <CheckCircle2 size={14} className="shrink-0" /> : <XCircle size={14} className="shrink-0" />}
            <span>{health.message}</span>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-end gap-2">
          {savedOrigin && (
            <button
              type="button"
              onClick={handleReset}
              className="quiet-button mr-auto"
            >
              <RotateCcw size={14} />
              恢复默认同源
            </button>
          )}
          <button
            type="button"
            onClick={() => { void handleTest() }}
            disabled={checking || previewInvalid}
            className="quiet-button"
          >
            <Activity size={14} />
            {checking ? '检测中…' : '测试连接'}
          </button>
          <button
            type="submit"
            disabled={!dirty || previewInvalid}
            className="primary-button"
          >
            保存配置
          </button>
        </div>
      </form>
    </div>
  )
}
