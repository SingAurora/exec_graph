import { useEffect, useRef, useState, type SetStateAction } from 'react'
import { deleteDraft, draftKeys, readDraft, saveDraft, type DraftScope } from '../../../entities/draft/api/drafts'
import { createDraftSyncRunner } from '../lib/draft-sync-runner'

/** 云端草稿的恢复/自动保存状态。 */
export type CloudDraftStatus = 'loading' | 'empty' | 'saving' | 'saved' | 'error' | 'conflict'

type Options<T> = {
  scope?: DraftScope
  initialValue: T
  validate: (value: unknown) => value is T
  restore?: (value: T) => T
  hasContent: (value: T) => boolean
  getAssetUuids?: (value: T) => string[]
  debounceMs?: number
  onRestored?: (value: T) => void
  onSchemaMismatch?: () => void
}

function scopeKey(scope?: DraftScope) {
  return scope ? draftKeys.detail(scope).join('/') : ''
}

function isConflictError(error: unknown): boolean {
  if (!(error instanceof Error)) return false
  if ('status' in error && (error as { status?: unknown }).status === 409) return true
  return /其他页面|已删除|冲突/.test(error.message)
}

function defaultAssetUuids(value: unknown): string[] {
  if (!value || typeof value !== 'object' || !('images' in value)) return []
  const images = (value as { images?: unknown }).images
  if (!Array.isArray(images)) return []
  return images.flatMap((image) => image && typeof image === 'object' && typeof (image as { assetUuid?: unknown }).assetUuid === 'string' ? [(image as { assetUuid: string }).assetUuid] : [])
}

/** 云端工作区草稿；读取和保存都会续期 7 天，不做本地缓存，串行同步防止并发 409，版本不匹配时自动清空。 */
export function useCloudDraft<T>({
  scope,
  initialValue,
  validate,
  restore,
  hasContent,
  getAssetUuids,
  debounceMs = 1500,
  onRestored,
  onSchemaMismatch,
}: Options<T>) {
  const [value, setValue] = useState(initialValue)
  const [ready, setReady] = useState(!scope)
  const [status, setStatus] = useState<CloudDraftStatus>(scope ? 'loading' : 'empty')
  const [savedAt, setSavedAt] = useState<string | null>(null)
  const [restored, setRestored] = useState(false)
  const latest = useRef(initialValue)
  const options = useRef({ initialValue, validate, restore, hasContent, getAssetUuids, debounceMs, onRestored, onSchemaMismatch })
  options.current = { initialValue, validate, restore, hasContent, getAssetUuids, debounceMs, onRestored, onSchemaMismatch }
  const version = useRef(0)
  const active = useRef(false)
  const loaded = useRef(!scope)
  const dirty = useRef(false)
  const stopped = useRef(false)
  const revision = useRef(0)
  const timer = useRef<number | undefined>(undefined)
  const runnerRef = useRef(createDraftSyncRunner())

  const persistOnce = async (): Promise<boolean> => {
    if (!scope || !loaded.current || !dirty.current || stopped.current) return true
    dirty.current = false
    const currentRevision = ++revision.current
    const content = options.current.hasContent(latest.current)
    if (!content) {
      if (version.current > 0) {
        if (active.current) setStatus('saving')
        try {
          await deleteDraft(scope)
          version.current = 0
          if (active.current && currentRevision === revision.current) {
            setSavedAt(null)
            setRestored(false)
            setStatus('empty')
          }
          return true
        } catch {
          dirty.current = true
          if (active.current && currentRevision === revision.current) setStatus('error')
          return false
        }
      }
      if (active.current && currentRevision === revision.current) {
        setSavedAt(null)
        setRestored(false)
        setStatus('empty')
      }
      return true
    }
    if (active.current) setStatus('saving')
    try {
      const assets = options.current.getAssetUuids
        ? options.current.getAssetUuids(latest.current)
        : defaultAssetUuids(latest.current)
      const saved = await saveDraft(scope, latest.current, assets, version.current)
      version.current = saved.version
      if (active.current && currentRevision === revision.current) {
        setSavedAt(saved.lastAccessedAt)
        setRestored(false)
        setStatus('saved')
      }
      return true
    } catch (error) {
      dirty.current = true
      if (currentRevision !== revision.current) return false
      if (active.current) setStatus(isConflictError(error) ? 'conflict' : 'error')
      return false
    }
  }
  const persist = (): Promise<boolean> => runnerRef.current.enqueuePersist(() => persistOnce())
  const persistRef = useRef(persist)
  persistRef.current = persist

  useEffect(() => {
    active.current = true
    stopped.current = false
    dirty.current = false
    version.current = 0
    let cancelled = false
    if (!scope) {
      loaded.current = true
      setReady(true)
      setStatus('empty')
      setSavedAt(null)
      setRestored(false)
      return () => {
        active.current = false
      }
    }
    loaded.current = false
    setReady(false)
    setStatus('loading')
    setSavedAt(null)
    setRestored(false)
    void readDraft(scope)
      .then(async (draft) => {
        if (cancelled) return
        if (draft && !options.current.validate(draft.payload)) {
          // 草稿结构版本已过期：先删除云端旧草稿再放行后续保存，避免 409 竞态。
          await runnerRef.current.runExclusive(async () => {
            await deleteDraft(scope).catch(() => undefined)
          })
          if (cancelled) return
          version.current = 0
          latest.current = options.current.initialValue
          loaded.current = true
          setValue(options.current.initialValue)
          setStatus('empty')
          setReady(true)
          options.current.onSchemaMismatch?.()
          return
        }
        version.current = draft?.version ?? 0
        const valid = Boolean(draft)
        const restoredValue = valid
          ? (options.current.restore?.(draft!.payload as T) ?? (draft!.payload as T))
          : options.current.initialValue
        latest.current = restoredValue
        loaded.current = true
        setValue(restoredValue)
        const restoredHasContent = valid && options.current.hasContent(restoredValue)
        setSavedAt(restoredHasContent ? (draft?.lastAccessedAt ?? null) : null)
        setRestored(restoredHasContent)
        setStatus(restoredHasContent ? 'saved' : 'empty')
        setReady(true)
        if (restoredHasContent) options.current.onRestored?.(restoredValue)
      })
      .catch(() => {
        if (!cancelled) {
          setStatus('error')
          setReady(true)
        }
      })
    return () => {
      cancelled = true
      if (timer.current !== undefined) {
        window.clearTimeout(timer.current)
        timer.current = undefined
      }
      if (loaded.current && dirty.current && !stopped.current) {
        void persistRef.current()
      }
      active.current = false
    }
    // 作用域变化时重新读取；对象引用每次渲染都变，使用 key 控制。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scopeKey(scope)])

  const update = (next: SetStateAction<T>) => {
    if (!loaded.current || stopped.current) return
    latest.current = typeof next === 'function' ? (next as (current: T) => T)(latest.current) : next
    setValue(latest.current)
    dirty.current = true
    setRestored(false)
    if (options.current.hasContent(latest.current) || version.current > 0) {
      setStatus('saving')
    } else {
      setStatus('empty')
    }
    if (timer.current !== undefined) {
      window.clearTimeout(timer.current)
      timer.current = undefined
    }
    timer.current = window.setTimeout(() => {
      timer.current = undefined
      void persistRef.current()
    }, options.current.debounceMs)
  }

  const flush = async (): Promise<boolean> => {
    if (timer.current !== undefined) {
      window.clearTimeout(timer.current)
      timer.current = undefined
    }
    return persistRef.current()
  }

  const retry = () => {
    if (!scope || stopped.current) return
    if (timer.current !== undefined) {
      window.clearTimeout(timer.current)
      timer.current = undefined
    }
    void runnerRef.current.runExclusive(async () => {
      if (active.current) setStatus('saving')
      try {
        const remote = await readDraft(scope)
        version.current = remote?.version ?? 0
        loaded.current = true
        dirty.current = true
      } catch {
        if (active.current) setStatus('error')
        return
      }
      await persistOnce()
    })
  }

  const remove = async () => {
    stopped.current = true
    if (timer.current !== undefined) {
      window.clearTimeout(timer.current)
      timer.current = undefined
    }
    await runnerRef.current.runExclusive(async () => {
      if (scope) await deleteDraft(scope).catch(() => undefined)
      version.current = 0
      dirty.current = false
      loaded.current = true
    })
    setSavedAt(null)
    setRestored(false)
    setStatus('empty')
  }

  const discard = () => {
    stopped.current = true
    if (timer.current !== undefined) {
      window.clearTimeout(timer.current)
      timer.current = undefined
    }
    latest.current = options.current.initialValue
    setValue(options.current.initialValue)
    setSavedAt(null)
    setRestored(false)
    setStatus('empty')
    void runnerRef.current.runExclusive(async () => {
      if (scope) await deleteDraft(scope).catch(() => undefined)
      version.current = 0
      dirty.current = false
      loaded.current = true
      stopped.current = false
    })
  }

  return {
    value,
    update,
    ready,
    status,
    savedAt,
    restored,
    hasDraft: hasContent(value),
    hasPendingSync: status === 'saving' || status === 'error' || status === 'conflict',
    retry,
    flush,
    remove,
    discard,
  }
}
