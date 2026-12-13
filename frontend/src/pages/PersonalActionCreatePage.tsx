import type { PersonalActionView } from '../entities/personal-action/model/types'
import { PersonalActionComposer } from '../widgets/personal-action-composer/ui/PersonalActionComposer'

type Props = {
  /** 传入行动 UUID 时作为编辑行动页，否则作为记录行动页。 */
  actionUuid?: string
  onBack: () => void
  onCreated: (action: PersonalActionView) => void
}

/** 个人行动库新建与编辑页面壳层，编排返回与保存成功后的跳转。 */
export function PersonalActionCreatePage({ actionUuid, onBack, onCreated }: Props) {
  return (
    <PersonalActionComposer actionUuid={actionUuid} onBack={onBack} onCreated={onCreated} />
  )
}
