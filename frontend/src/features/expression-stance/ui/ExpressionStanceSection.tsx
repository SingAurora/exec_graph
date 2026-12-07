import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState, type SubmitEvent } from 'react'
import type { CitationStance } from '../../../entities/action/model/types'
import { CitationStanceBadge } from '../../../entities/action/ui/CitationStanceBadge'
import { ProfilePreview } from '../../../entities/profile/ui/ProfilePreview'
import { formatFullPublicationTime, formatPublicationTime } from '../../../shared/lib/date'
import { Avatar } from '../../../shared/ui/Avatar'
import { useAuthStore } from '../../auth/model/auth-store'
import {
  canSubmitExpressionStance,
  EXPRESSION_STANCE_OPINION_LIMIT,
} from '../model/rules'
import {
  deleteExpressionStance,
  expressionStanceKeys,
  listExpressionStances,
  setExpressionStance,
  type ExpressionStanceList,
} from '../api/stances'

const MAX_OPINION_HEIGHT_PX = 144

const stanceOptions: { value: CitationStance; label: string; required: boolean; placeholder: string }[] = [
  { value: 'adopt', label: '认可', required: false, placeholder: `补充认可原因（选填，最多 ${EXPRESSION_STANCE_OPINION_LIMIT} 字）` },
  { value: 'doubt', label: '质疑', required: true, placeholder: `写明质疑这条表达的疑问点（必填，最多 ${EXPRESSION_STANCE_OPINION_LIMIT} 字）` },
  { value: 'reject', label: '反对', required: true, placeholder: `写明反对这条表达的理由（必填，最多 ${EXPRESSION_STANCE_OPINION_LIMIT} 字）` },
]

/** 表达正文下方的任意人轻表态区：认可直接可发、质疑与反对须写明理由，与正式跨表达引用分层展示。 */
export function ExpressionStanceSection({ nodeUuid, viewer }: { nodeUuid: string; viewer?: { uuid: string } | null }) {
  const client = useQueryClient()
  const authStatus = useAuthStore((state) => state.status)
  const storeUser = useAuthStore((state) => state.user)
  const currentUser = viewer !== undefined ? viewer : (authStatus === 'signed-in' ? storeUser : null)
  const isSignedIn = Boolean(currentUser)

  const { data, isLoading, isError } = useQuery({
    queryKey: expressionStanceKeys.list(nodeUuid),
    queryFn: ({ signal }) => listExpressionStances(nodeUuid, signal),
  })

  const mine = isSignedIn
    ? data?.items.find((item) => item.userUuid === currentUser?.uuid)
    : undefined

  const [stance, setStance] = useState<CitationStance>(mine?.stance ?? 'adopt')
  const [opinion, setOpinion] = useState(mine?.opinion ?? '')
  const [formError, setFormError] = useState('')
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    setStance(mine?.stance ?? 'adopt')
    setOpinion(mine?.opinion ?? '')
    setFormError('')
  }, [mine?.stance, mine?.opinion, nodeUuid])

  useEffect(() => {
    const element = textareaRef.current
    if (!element) return
    element.style.height = 'auto'
    element.style.height = `${Math.min(element.scrollHeight, MAX_OPINION_HEIGHT_PX)}px`
  }, [opinion, isSignedIn])

  const saveMutation = useMutation({
    mutationFn: (input: { nodeUuid: string; stance: CitationStance; opinion: string }) => setExpressionStance(input),
    onSuccess(next: ExpressionStanceList) {
      client.setQueryData(expressionStanceKeys.list(nodeUuid), next)
      setFormError('')
    },
    onError(error) {
      setFormError(error instanceof Error ? error.message : '表态提交失败，请重试')
    },
  })

  const removeMutation = useMutation({
    mutationFn: () => deleteExpressionStance(nodeUuid),
    onSuccess(next: ExpressionStanceList) {
      client.setQueryData(expressionStanceKeys.list(nodeUuid), next)
      setStance('adopt')
      setOpinion('')
      setFormError('')
    },
    onError(error) {
      setFormError(error instanceof Error ? error.message : '撤回失败，请重试')
    },
  })

  const submitting = saveMutation.isPending || removeMutation.isPending
  const counts = data?.counts ?? { adopt: 0, doubt: 0, reject: 0 }
  const items = data?.items ?? []
  const activeOption = stanceOptions.find((option) => option.value === stance) ?? stanceOptions[0]
  const trimmedOpinion = opinion.trim()
  const opinionCount = [...trimmedOpinion].length
  const overLimit = opinionCount > EXPRESSION_STANCE_OPINION_LIMIT
  const requiresOpinion = activeOption.required
  const canSubmit = isSignedIn && !submitting && canSubmitExpressionStance({ stance, opinion, previous: mine })

  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!canSubmit) return
    setFormError('')
    saveMutation.mutate({ nodeUuid, stance, opinion: trimmedOpinion })
  }

  return (
    <section className="mt-7 border-t border-line pt-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-ink">表态与说明</h3>
        <div className="flex flex-wrap items-center gap-3 text-xs tabular-nums text-muted">
          <span className="inline-flex items-center gap-1"><CitationStanceBadge stance="adopt" compact />认可 {counts.adopt}</span>
          <span className="inline-flex items-center gap-1"><CitationStanceBadge stance="doubt" compact />质疑 {counts.doubt}</span>
          <span className="inline-flex items-center gap-1"><CitationStanceBadge stance="reject" compact />反对 {counts.reject}</span>
        </div>
      </div>

      {isSignedIn ? (
        <form className="mt-3 grid gap-2.5 rounded-lg border border-line bg-paper p-3" onSubmit={submit}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {stanceOptions.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  disabled={submitting}
                  data-active={stance === option.value}
                  onClick={() => setStance(option.value)}
                  className="inline-flex items-center gap-1.5 rounded-md border border-line bg-surface px-2.5 py-1 text-xs font-medium text-muted transition hover:text-ink data-[active=true]:border-signal data-[active=true]:bg-signal-soft data-[active=true]:text-signal"
                >
                  <CitationStanceBadge stance={option.value} compact />
                  {option.label}
                </button>
              ))}
            </div>
            {mine && (
              <button
                type="button"
                disabled={submitting}
                onClick={() => removeMutation.mutate()}
                className="text-button text-xs text-muted hover:text-coral"
              >
                撤回表态
              </button>
            )}
          </div>
          <textarea
            ref={textareaRef}
            rows={2}
            className="min-h-16 max-h-36 w-full resize-none overflow-y-auto rounded-md border border-line bg-surface px-2.5 py-2 text-xs leading-5 text-ink outline-none focus:border-signal"
            maxLength={EXPRESSION_STANCE_OPINION_LIMIT}
            value={opinion}
            disabled={submitting}
            placeholder={activeOption.placeholder}
            onChange={(event) => setOpinion(event.target.value)}
            title="表态说明"
          />
          {formError && <p className="text-xs text-coral">{formError}</p>}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] text-muted">
              {requiresOpinion ? '质疑和反对需写明理由' : '认可可直接发表，也可补充说明'}
            </span>
            <div className="flex items-center gap-2.5">
              <span className={`text-[11px] tabular-nums ${overLimit ? 'text-coral' : 'text-muted'}`}>
                {opinionCount}/{EXPRESSION_STANCE_OPINION_LIMIT}
              </span>
              <button className="primary-button" type="submit" disabled={!canSubmit}>
                {saveMutation.isPending ? '提交中…' : mine ? '更新表态' : '发表表态'}
              </button>
            </div>
          </div>
        </form>
      ) : (
        <p className="mt-3 rounded-lg bg-soft px-3 py-2 text-xs leading-5 text-muted">
          登录后可对这条表达发表认可、质疑或反对表态。
        </p>
      )}

      <div className="mt-4 grid gap-3">
        {isLoading && <p className="text-xs text-muted">正在加载表态…</p>}
        {isError && <p className="text-xs text-coral">暂时无法读取表态列表，请稍后重试。</p>}
        {!isLoading && !isError && items.length === 0 && (
          <p className="text-xs text-muted">还没有人表态。</p>
        )}
        {items.map((item) => {
          const authorName = item.author?.name ?? item.userUuid
          const opinionText = item.opinion.trim()
          return (
            <div key={item.uuid} className="rounded-lg border border-line bg-paper/70 px-3 py-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex min-w-0 items-center gap-2">
                  <CitationStanceBadge stance={item.stance} compact />
                  <ProfilePreview
                    profile={item.author}
                    userUuid={item.userUuid}
                    className="inline-flex min-w-0 items-center gap-1.5 font-medium text-ink hover:text-signal"
                  >
                    <Avatar profile={item.author} label={authorName.slice(0, 1)} size="tiny" />
                    <span className="max-w-[140px] truncate">{authorName}</span>
                  </ProfilePreview>
                </div>
                <time className="text-[11px] text-muted" dateTime={item.updatedAt} title={formatFullPublicationTime(item.updatedAt)}>
                  {formatPublicationTime(item.updatedAt)}
                </time>
              </div>
              {opinionText && (
                <p className="mt-1.5 whitespace-pre-wrap break-words text-xs leading-5 text-copy">{opinionText}</p>
              )}
            </div>
          )
        })}
      </div>
    </section>
  )
}
