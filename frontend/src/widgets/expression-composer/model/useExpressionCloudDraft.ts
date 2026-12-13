import { useEffect, useRef, useState } from 'react'
import { deleteDraft, draftKeys, readDraft, saveDraft, type DraftScope } from '../../../entities/draft/api/drafts'
import { resolveExpressionDraft } from '../../../entities/expression/api/expressions'
import type { ExpressionDraftResolvedView } from '../../../entities/expression/model/types'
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

/** 写观点 / 修改观点专用云端草稿同步 Hook：自动恢复、防抖保存、版本不匹配自动清空、支持立即落盘。 */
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

  const serialized = serializeExpressionDraftPayload(payload)
  const latestRef = useRef({ payload, serialized, hasContent, scope, onHydrated, onSchemaMismatch, onDiscardReset })
  latestRef.current = { payload, serialized, hasContent, scope, onHydrated, onSchemaMismatch, onDiscardReset }

  const persist = async (): Promise<boolean> => {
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
        setStatus(error instanceof Error && /其他页面/.test(error.message) ? 'conflict' : 'error')
      }
      return false
    }
  }
  const persistRef = useRef(persist)
  persistRef.current = persist

  const scopeKey = draftKeys.detail(scope).join('/')

  useEffect(() => {
    if (!enabled) return
    activeRef.current = true
    stoppedRef.current = false
    loadedRef.current = false
    dirtyRef.current = false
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
          setStatus('empty')
          return
        }
        if (!isExpressionCloudDraftPayload(draft.payload)) {
          versionRef.current = 0
          lastSavedKeyRef.current = latestRef.current.serialized
          setStatus('empty')
          void deleteDraft(scope).catch(() => undefined)
          latestRef.current.onSchemaMismatch()
          return
        }
        versionRef.current = draft.version
        const resolved = await resolveExpressionDraft({
          graphUuid,
          conversationUuid: draft.payload.conversationUuid,
          generationUuid: draft.payload.generationUuid,
          problemUuid: draft.payload.problemUuid,
          actionUuids: draft.payload.actionUuids,
          citationUuids: draft.payload.citations.map((c) => c.sourceExpressionUuid),
        })
        if (cancelled) return
        lastSavedKeyRef.current = serializeExpressionDraftPayload(draft.payload)
        latestRef.current.onHydrated(resolved, draft.payload)
        setSavedAt(draft.lastAccessedAt)
        setRestored(true)
        setStatus('saved')
      })
      .catch(() => {
        if (!cancelled) {
          lastSavedKeyRef.current = latestRef.current.serialized
          setStatus('error')
        }
      })
      .finally(() => {
        if (cancelled) return
        loadedRef.current = true
        setReady(true)
      })

    return () => {
      cancelled = true
      if (timerRef.current !== undefined) {
        window.clearTimeout(timerRef.current)
        timerRef.current = undefined
      }
      void persistRef.current()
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
    if (!loadedRef.current || stoppedRef.current) return
    dirtyRef.current = true
    void flush()
  }

  const remove = async () => {
    stoppedRef.current = true
    if (timerRef.current !== undefined) {
      window.clearTimeout(timerRef.current)
      timerRef.current = undefined
    }
    await deleteDraft(latestRef.current.scope).catch(() => undefined)
    versionRef.current = 0
    dirtyRef.current = false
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
    void deleteDraft(latestRef.current.scope).catch(() => undefined)
    versionRef.current = 0
    dirtyRef.current = false
    setSavedAt(null)
    setRestored(false)
    setStatus('empty')
    latestRef.current.onDiscardReset()
    lastSavedKeyRef.current = ''
    stoppedRef.current = false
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
