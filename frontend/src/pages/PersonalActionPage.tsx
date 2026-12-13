import { PersonalActionDetail } from '../widgets/personal-action-detail/ui/PersonalActionDetail'

type Props = {
  actionUuid: string
  currentUserUuid: string
  onBack: () => void
  onEdit?: (actionUuid: string) => void
  onOpenGraph: (graphUuid: string) => void
  onOpenExpression?: (graphUuid: string, expressionUuid: string) => void
}

/** 个人行动详情页面壳层，仅编排页面级参数并交由 widget 渲染。 */
export function PersonalActionPage({
  actionUuid,
  currentUserUuid,
  onBack,
  onEdit,
  onOpenGraph,
  onOpenExpression,
}: Props) {
  return (
    <PersonalActionDetail
      actionUuid={actionUuid}
      currentUserUuid={currentUserUuid}
      onBack={onBack}
      onEdit={onEdit}
      onOpenGraph={onOpenGraph}
      onOpenExpression={onOpenExpression}
    />
  )
}
