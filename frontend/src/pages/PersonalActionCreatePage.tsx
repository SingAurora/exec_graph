import type { PersonalActionView } from '../entities/personal-action/model/types'
import { PersonalActionComposer } from '../widgets/ai/PersonalActionComposer'

type Props = {
  onBack: () => void
  onCreated: (action: PersonalActionView) => void
}

/** 个人行动库新建页面壳层，编排返回与创建成功后的跳转。 */
export function PersonalActionCreatePage({ onBack, onCreated }: Props) {
  return (
    <PersonalActionComposer onBack={onBack} onCreated={onCreated} />
  )
}
