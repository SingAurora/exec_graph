import { BookmarkPlus, Check, UserPlus } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Tooltip } from '../../../shared/ui/tooltip/Tooltip'
import { useToast } from '../../../shared/ui/toast/useToast'

type Props = {
  kind: 'graph' | 'user' | 'problem'
  name: string
  following: boolean
  disabledReason?: string
  onChange: (following: boolean) => boolean | Promise<boolean>
}

/** Follows an object explicitly, with a recoverable unsubscribe and shared feedback. */
export function FollowButton({ kind, name, following, disabledReason, onChange }: Props) {
  const { showToast } = useToast()
  const pending = useRef(false)
  const [saving, setSaving] = useState(false)
  const [active, setActive] = useState(following)
  useEffect(() => setActive(following), [following])
  const change = async (next: boolean) => {
    if (disabledReason || pending.current) return
    pending.current = true; setSaving(true); setActive(next)
    try {
      if (!await onChange(next)) throw new Error('关注状态未保存')
    } catch (error) {
      setActive(!next)
      showToast({ kind: 'error', message: error instanceof Error ? error.message : '关注操作失败，请重试' })
    } finally { pending.current = false; setSaving(false) }
  }
  const Icon = active ? Check : kind === 'user' ? UserPlus : BookmarkPlus
  const kindLabel = { graph: '引文图', user: '用户', problem: '问题' }[kind]
  const label = active ? '已关注' : kind === 'problem' ? '关注问题' : '关注'
  const buttonClass = active || disabledReason ? 'quiet-button shrink-0' : 'primary-button shrink-0'
  const button = <button type="button" className={buttonClass} title={`${active ? '取消关注' : '关注'}${kindLabel}：${name}${disabledReason ? `，${disabledReason}` : ''}`} disabled={Boolean(disabledReason) || saving} onClick={() => { void change(!active) }}><Icon size={15} />{label}</button>
  return (
    disabledReason ? <Tooltip content={disabledReason}><span className="inline-flex" tabIndex={0}>{button}</span></Tooltip> : button
  )
}
