import { useEffect, useRef, useState } from 'react'
import { deleteDraft, draftKeys, readDraft, saveDraft, type DraftScope } from '../../../entities/draft/api/drafts'
import { resolveExpressionDraft } from '../../../entities/expression/api/expressions'
import type { ExpressionDraftResolvedView } from '../../../entities/expression/model/types'
import { createDraftSyncRunner } from '../../../features/draft/lib/draft-sync-runner'
import type { CloudDraftStatus } from '../../../features/draft/model/useCloudDraft'
import {
  isExpressionCloudDraftPayload,
  serializeExpressionDraftPayload,
  type ExpressionCloudDraftPayload,
} from '../lib/expressionDraft'

type Options = {
  scope: DraftScope
  graphUuid: string
  enabled: boolean
  payload: ExpressionCloudDraftPayload
  hasContent: boolean
  debounceMs?: number
  onHydrated: (resolved: ExpressionDraftResolvedView, raw: ExpressionCloudDraftPayload) => void
  onSchemaMismatch: () => void
  onDiscardReset: () => void
}

function isConflictError(error: unknown): boolean {
  if (!(error instanceof Error)) return false
  if ('status' in error && (error as { status?: unknown }).status === 409) return true
  return /其他页面|已删除|冲突/.test(error.message)
}

/** 写观点 / 修改观点专用云端草稿同步 Hook：自动恢复、串行防抖保存、版本不匹配自动清空、支持立即落盘。 */
export function useExpressionCloudDraft({
  scope,
  graphUuid,
  enabled,
  payload,
  hasContent,
  debounceMs = 1500,
  onHydrated,
  onSchemaMismatch,
  onDiscardReset,
}: Options) {
  const [ready, setReady] = useState(false)
  const [status, setStatus] = useState<CloudDraftStatus>('loading')
  const [savedAt, setSavedAt] = useState<string | null>(null)
  const [restored, setRestored] = useState(false)

  const versionRef = useRef(0)
  const loadedRef = useRef(false)
  const activeRef = useRef(false)
  const stoppedRef = useRef(false)
  const dirtyRef = useRef(false)
  const revisionRef = useRef(0)
  const timerRef = useRef<number | undefined>(undefined)
  const lastSavedKeyRef = useRef('')
  const runnerRef = useRef(createDraftSyncRunner())

  const serialized = serializeExpressionDraftPayload(payload)
  const latestRef = useRef({ payload, serialized, hasContent, scope, onHydrated, onSchemaMismatch, onDiscardReset })
  latestRef.current = { payload, serialized, hasContent, scope, onHydrated, onSchemaMismatch, onDiscardReset }

  const persistOnce = async (): Promise<boolean> => {
    const curr = latestRef.current
    if (!loadedRef.current || !dirtyRef.current || stoppedRef.current) return true
    dirtyRef.current = false
    const rev = ++revisionRef.current
    if (!curr.hasContent) {
      if (versionRef.current > 0) {
        if (activeRef.current) setStatus('saving')
        try {
          await deleteDraft(curr.scope)
          versionRef.current = 0
          lastSavedKeyRef.current = curr.serialized
          if (activeRef.current && rev === revisionRef.current) {
            setSavedAt(null)
            setRestored(false)
            setStatus('empty')
          }
          return true
        } catch {
          dirtyRef.current = true
          if (activeRef.current && rev === revisionRef.current) setStatus('error')
          return false
        }
      }
      lastSavedKeyRef.current = curr.serialized
      if (activeRef.current && rev === revisionRef.current) {
        setSavedAt(null)
        setRestored(false)
        setStatus('empty')
      }
      return true
    }

    if (activeRef.current) setStatus('saving')
    try {
      const saved = await saveDraft(curr.scope, curr.payload, [], versionRef.current)
      versionRef.current = saved.version
      lastSavedKeyRef.current = curr.serialized
      if (activeRef.current && rev === revisionRef.current) {
        setSavedAt(saved.lastAccessedAt)
        setRestored(false)
        setStatus('saved')
      }
      return true
    } catch (error) {
      dirtyRef.current = true
      if (rev !== revisionRef.current) return false
      if (activeRef.current) {
        setStatus(isConflictError(error) ? 'conflict' : 'error')
      }
      return false
    }
  }

  const persist = (): Promise<boolean> => runnerRef.current.enqueuePersist(() => persistOnce())
  const persistRef = useRef(persist)
  persistRef.current = persist

  const scopeKey = draftKeys.detail(scope).join('/')

  useEffect(() => {
    if (!enabled) return
    activeRef.current = true
    stoppedRef.current = false
    loadedRef.current = false
    dirtyRef.current = false
    versionRef.current = 0
    let cancelled = false
    setReady(false)
    setStatus('loading')
    setSavedAt(null)
    setRestored(false)

    void readDraft(scope)
      .then(async (draft) => {
        if (cancelled) return
        if (!draft) {
          versionRef.current = 0
          lastSavedKeyRef.current = latestRef.current.serialized
          loadedRef.current = true
          setStatus('empty')
          setReady(true)
          return
        }
        if (!isExpressionCloudDraftPayload(draft.payload)) {
          await runnerRef.current.runExclusive(async () => {
            await deleteDraft(scope).catch(() => undefined)
          })
          if (cancelled) return
          versionRef.current = 0
          lastSavedKeyRef.current = latestRef.current.serialized
          loadedRef.current = true
          setStatus('empty')
          setReady(true)
          latestRef.current.onSchemaMismatch()
          return
        }
        const resolved = await resolveExpressionDraft({
          graphUuid,
          conversationUuid: draft.payload.conversationUuid,
          generationUuid: draft.payload.generationUuid,
          problemUuid: draft.payload.problemUuid,
          actionUuids: draft.payload.actionUuids,
          citationUuids: draft.payload.citations.map((c) => c.sourceExpressionUuid),
        })
        if (cancelled) return
        versionRef.current = draft.version
        lastSavedKeyRef.current = serializeExpressionDraftPayload(draft.payload)
        latestRef.current.onHydrated(resolved, draft.payload)
        loadedRef.current = true
        setSavedAt(draft.lastAccessedAt)
        setRestored(true)
        setStatus('saved')
        setReady(true)
      })
      .catch(() => {
        if (!cancelled) {
          // 读取草稿失败时保持 loadedRef=false，避免用错误的 version=0 覆盖服务端已有草稿引发 409。
          lastSavedKeyRef.current = latestRef.current.serialized
          setStatus('error')
          setReady(true)
        }
      })

    return () => {
      cancelled = true
      if (timerRef.current !== undefined) {
        window.clearTimeout(timerRef.current)
        timerRef.current = undefined
      }
      if (loadedRef.current && dirtyRef.current && !stoppedRef.current) {
        void persistRef.current()
      }
      activeRef.current = false
    }
    // 作用域和就绪开关变化时重新读取云端草稿。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scopeKey, enabled, graphUuid])

  useEffect(() => {
    if (!ready || !loadedRef.current || stoppedRef.current) return
    if (serialized === lastSavedKeyRef.current) return
    if (!hasContent && versionRef.current === 0) {
      lastSavedKeyRef.current = serialized
      dirtyRef.current = false
      setStatus('empty')
      return
    }
    dirtyRef.current = true
    setRestored(false)
    setStatus('saving')
    if (timerRef.current !== undefined) {
      window.clearTimeout(timerRef.current)
      timerRef.current = undefined
    }
    timerRef.current = window.setTimeout(() => {
      timerRef.current = undefined
      void persistRef.current()
    }, debounceMs)
    return () => {
      if (timerRef.current !== undefined) {
        window.clearTimeout(timerRef.current)
        timerRef.current = undefined
      }
    }
  }, [ready, serialized, hasContent, debounceMs])

  const flush = async (): Promise<boolean> => {
    if (timerRef.current !== undefined) {
      window.clearTimeout(timerRef.current)
      timerRef.current = undefined
    }
    if (serialized !== lastSavedKeyRef.current) {
      dirtyRef.current = true
    }
    return persistRef.current()
  }

  const retry = () => {
    if (stoppedRef.current) return
    if (timerRef.current !== undefined) {
      window.clearTimeout(timerRef.current)
      timerRef.current = undefined
    }
    void runnerRef.current.runExclusive(async () => {
      if (activeRef.current) setStatus('saving')
      try {
        // 先同步服务端最新版本，再按最新版本号落盘，避免 409 或初始读取失败后陷入死循环。
        const remote = await readDraft(latestRef.current.scope)
        versionRef.current = remote?.version ?? 0
        loadedRef.current = true
        dirtyRef.current = true
      } catch {
        if (activeRef.current) setStatus('error')
        return
      }
      await persistOnce()
    })
  }

  const remove = async () => {
    stoppedRef.current = true
    if (timerRef.current !== undefined) {
      window.clearTimeout(timerRef.current)
      timerRef.current = undefined
    }
    await runnerRef.current.runExclusive(async () => {
      await deleteDraft(latestRef.current.scope).catch(() => undefined)
      versionRef.current = 0
      dirtyRef.current = false
    })
    setSavedAt(null)
    setRestored(false)
    setStatus('empty')
  }

  const discard = () => {
    stoppedRef.current = true
    if (timerRef.current !== undefined) {
      window.clearTimeout(timerRef.current)
      timerRef.current = undefined
    }
    latestRef.current.onDiscardReset()
    lastSavedKeyRef.current = ''
    setSavedAt(null)
    setRestored(false)
    setStatus('empty')
    void runnerRef.current.runExclusive(async () => {
      await deleteDraft(latestRef.current.scope).catch(() => undefined)
      versionRef.current = 0
      dirtyRef.current = false
      loadedRef.current = true
      lastSavedKeyRef.current = latestRef.current.serialized
      stoppedRef.current = false
    })
  }

  return {
    ready,
    status,
    savedAt,
    restored,
    hasPendingSync: status === 'saving' || status === 'error' || status === 'conflict',
    retry,
    flush,
    remove,
    discard,
  }
}
