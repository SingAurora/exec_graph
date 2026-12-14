import { Plus, Tag, X } from 'lucide-react'
import { Popover } from 'radix-ui'
import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  expressionKeys,
  readUserExpressionTags,
  setExpressionTags,
} from '../../../entities/expression/api/expressions'
import {
  EXPRESSION_MAX_USER_TAGS,
  EXPRESSION_TAG_MAX_RUNES,
} from '../../../entities/expression/model/limits'
import type { ExpressionDetailView } from '../../../entities/expression/model/types'
import { Tooltip } from '../../../shared/ui/tooltip/Tooltip'
import { useToast } from '../../../shared/ui/toast/useToast'

type Props = {
  expressionUuid: string
  graphUuid: string
  tags: string[]
}

function normalizeTagInput(raw: string): string {
  return raw.trim().replace(/^[#＃]+/, '').trim()
}

/** 观点详情页头部「私有标签」浮层：仅当前登录用户可见，支持快速勾选历史标签或回车新增。 */
export function ExpressionTagPopover({ expressionUuid, graphUuid, tags }: Props) {
  const queryClient = useQueryClient()
  const { showToast } = useToast()
  const [open, setOpen] = useState(false)
  const [input, setInput] = useState('')
  const [errorText, setErrorText] = useState('')

  const userTagsQuery = useQuery({
    queryKey: expressionKeys.userTags(graphUuid),
    queryFn: ({ signal }) => readUserExpressionTags(graphUuid, signal),
    enabled: open,
  })

  const mutation = useMutation({
    mutationFn: (nextTags: string[]) => setExpressionTags(expressionUuid, nextTags),
    onSuccess: (saved) => {
      queryClient.setQueryData<ExpressionDetailView>(
        expressionKeys.detail(expressionUuid),
        (prev) => (prev ? { ...prev, myTags: saved.tags } : prev),
      )
      void queryClient.invalidateQueries({ queryKey: ['expressions', 'user-tags'] })
      void queryClient.invalidateQueries({ queryKey: ['expressions', 'composer-picker'] })
      void queryClient.invalidateQueries({ queryKey: ['expressions', 'graph'] })
      void queryClient.invalidateQueries({ queryKey: ['expressions', 'feed'] })
      void queryClient.invalidateQueries({ queryKey: ['expressions', 'profile'] })
      void queryClient.invalidateQueries({ queryKey: ['expressions', 'following'] })
      setErrorText('')
    },
    onError: (err) => {
      const msg = err instanceof Error ? err.message : '保存标签失败'
      setErrorText(msg)
      showToast({ message: msg, kind: 'error' })
    },
  })

  const currentSet = new Set(tags.map((item) => item.toLowerCase()))
  const atLimit = tags.length >= EXPRESSION_MAX_USER_TAGS
  const suggestions = (userTagsQuery.data?.allTags ?? []).filter(
    (item) => !currentSet.has(item.toLowerCase()),
  )

  const commitAdd = (rawValue: string) => {
    const cleaned = normalizeTagInput(rawValue)
    if (!cleaned) return
    if ([...cleaned].length > EXPRESSION_TAG_MAX_RUNES) {
      setErrorText(`单个标签不能超过 ${EXPRESSION_TAG_MAX_RUNES} 字`)
      return
    }
    if (currentSet.has(cleaned.toLowerCase())) {
      setInput('')
      setErrorText('')
      return
    }
    if (atLimit) {
      setErrorText(`单条观点最多添加 ${EXPRESSION_MAX_USER_TAGS} 个私有标签`)
      return
    }
    setInput('')
    setErrorText('')
    mutation.mutate([...tags, cleaned])
  }

  const removeTag = (target: string) => {
    setErrorText('')
    mutation.mutate(tags.filter((item) => item !== target))
  }

  const tooltipText = tags.length > 0 ? `私有标签（${tags.length}）` : '添加私有标签'

  return (
    <Popover.Root open={open} onOpenChange={(next) => { setOpen(next); if (!next) setErrorText('') }}>
      <Tooltip content={tooltipText} side="bottom">
        <Popover.Trigger asChild>
          <button
            type="button"
            title={tooltipText}
            data-expression-tag-trigger
            data-tag-count={tags.length}
            className={`inline-flex size-7 cursor-pointer items-center justify-center rounded-md border-0 p-0 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal ${tags.length > 0 ? 'bg-signal-soft/75 text-signal hover:bg-signal-soft' : 'bg-transparent text-muted hover:bg-soft hover:text-ink'}`}
          >
            <Tag size={14} />
          </button>
        </Popover.Trigger>
      </Tooltip>
      <Popover.Portal>
        <Popover.Content
          align="end"
          sideOffset={8}
          collisionPadding={12}
          data-expression-tag-popover
          className="z-[90] w-[300px] max-w-[calc(100vw-24px)] rounded-xl border border-line bg-surface p-3.5 text-ink shadow-app outline-none"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink">
              <Tag size={13} className="text-signal" />
              私有标签
            </span>
            <span className="text-[11px] tabular-nums text-muted">
              {tags.length} / {EXPRESSION_MAX_USER_TAGS}
            </span>
          </div>
          <p className="mt-1 text-[11px] leading-4 text-muted">
            仅自己可见，在写观点选择引用时可按标签快速筛选。
          </p>

          {/* 当前已打标签 */}
          {tags.length > 0 && (
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {tags.map((tag) => (
                <span
                  key={tag}
                  className="inline-flex max-w-full items-center gap-1 rounded-full border border-signal/30 bg-signal-soft/65 px-2 py-0.5 text-xs text-signal"
                >
                  <span className="truncate">#{tag}</span>
                  <button
                    type="button"
                    title={`移除标签 ${tag}`}
                    disabled={mutation.isPending}
                    onClick={() => removeTag(tag)}
                    className="grid size-3.5 shrink-0 cursor-pointer place-items-center rounded-full border-0 bg-transparent p-0 text-signal/80 transition hover:bg-signal/15 hover:text-signal disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <X size={10} />
                  </button>
                </span>
              ))}
            </div>
          )}

          {/* 输入新增 */}
          <form
            className="mt-3 flex items-center gap-1.5"
            onSubmit={(event) => {
              event.preventDefault()
              commitAdd(input)
            }}
          >
            <input
              type="text"
              value={input}
              disabled={mutation.isPending || atLimit}
              onChange={(event) => {
                setInput(event.target.value)
                if (errorText) setErrorText('')
              }}
              placeholder={atLimit ? `已达 ${EXPRESSION_MAX_USER_TAGS} 个上限` : '输入标签名，回车添加…'}
              className="h-8 min-w-0 flex-1 rounded-lg border border-line bg-paper px-2.5 text-xs text-ink outline-none transition focus:border-signal disabled:cursor-not-allowed disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={mutation.isPending || atLimit || !normalizeTagInput(input)}
              className="inline-flex h-8 shrink-0 cursor-pointer items-center gap-1 rounded-lg border border-line bg-soft px-2.5 text-xs font-medium text-ink transition hover:border-signal/40 hover:text-signal disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Plus size={12} />
              添加
            </button>
          </form>

          {errorText && (
            <p className="mt-1.5 text-[11px] leading-4 text-coral">{errorText}</p>
          )}

          {/* 历史常用标签快速勾选 */}
          {suggestions.length > 0 && (
            <div className="mt-3 border-t border-line/70 pt-2.5">
              <p className="mb-1.5 text-[11px] font-medium text-muted">常用标签</p>
              <div className="flex max-h-[104px] flex-wrap gap-1.5 overflow-y-auto thin-scroll">
                {suggestions.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    disabled={mutation.isPending || atLimit}
                    onClick={() => commitAdd(tag)}
                    className="inline-flex max-w-full cursor-pointer items-center rounded-full border border-line/80 bg-paper px-2 py-0.5 text-[11px] text-copy transition hover:border-signal/40 hover:bg-signal-soft/45 hover:text-signal disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    <span className="truncate">#{tag}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  )
}
