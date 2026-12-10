import { PersonalActionDetail } from '../widgets/personal-action-detail/ui/PersonalActionDetail'

type Props = {
  actionUuid: string
  currentUserUuid: string
  onBack: () => void
  onOpenGraph: (graphUuid: string) => void
}

/** 个人行动详情页面壳层，仅编排页面级参数并交由 widget 渲染。 */
export function PersonalActionPage({ actionUuid, currentUserUuid, onBack, onOpenGraph }: Props) {
  return (
    <PersonalActionDetail
      actionUuid={actionUuid}
      currentUserUuid={currentUserUuid}
      onBack={onBack}
      onOpenGraph={onOpenGraph}
    />
  )
}
