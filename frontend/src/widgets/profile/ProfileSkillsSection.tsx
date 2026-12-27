import { Sparkles } from 'lucide-react'
import { useState } from 'react'
import type { UserSkillView } from '../../entities/skill/model/types'
import { SkillDetailDialog } from '../../entities/skill/ui/SkillDetailDialog'

/** 主页个人 Skill 清单：仅在有数据时展示最新一版 Skill 摘要，点击查看完整正文或移除。 */
export function ProfileSkillsSection({
  skills = [],
  currentUserUuid,
}: {
  skills?: UserSkillView[]
  currentUserUuid: string
}) {
  const [activeSkillUuid, setActiveSkillUuid] = useState<string | null>(null)

  if (skills.length === 0) return null

  return (
    <section className="border-b border-line py-5" data-profile-skills="true">
      <div className="mb-3 flex items-center justify-between gap-2 px-1">
        <h3 className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink">
          <Sparkles size={14} className="text-signal" />
          <span>使用的 Skill</span>
        </h3>
        <span className="text-xs tabular-nums text-muted">{skills.length} 个</span>
      </div>

      <ul className="grid gap-2 sm:grid-cols-2">
        {skills.map((skill) => (
          <li key={skill.uuid}>
            <button
              type="button"
              onClick={() => setActiveSkillUuid(skill.uuid)}
              className="group flex h-full w-full cursor-pointer flex-col items-start gap-1.5 rounded-xl border border-line/80 bg-surface px-3.5 py-3 text-left transition hover:border-signal/45 hover:bg-signal-soft/25 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal"
            >
              <div className="flex w-full items-center justify-between gap-2">
                <span className="min-w-0 truncate text-sm font-semibold text-ink transition-colors group-hover:text-signal">
                  {skill.name}
                </span>
                <span className="shrink-0 rounded-full bg-soft px-2 py-0.5 text-[11px] tabular-nums text-muted">
                  {skill.usageCount} 次行动
                </span>
              </div>
              {skill.summary && (
                <p className="line-clamp-2 text-xs leading-5 text-muted">
                  {skill.summary}
                </p>
              )}
            </button>
          </li>
        ))}
      </ul>

      {activeSkillUuid && (
        <SkillDetailDialog
          skillUuid={activeSkillUuid}
          currentUserUuid={currentUserUuid}
          onClose={() => setActiveSkillUuid(null)}
        />
      )}
    </section>
  )
}
