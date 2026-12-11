import { useQuery } from '@tanstack/react-query'
import { expressionKeys, readExpressionDetail } from '../../../entities/expression/api/expressions'
import type { ExpressionDetailView } from '../../../entities/expression/model/types'
import { Dialog } from '../../../shared/ui/dialog/Dialog'
import { ExpressionDetailBody } from './ExpressionDetailBody'

type Props = {
  expressionUuid: string | null
  currentUserUuid: string
  onClose: () => void
  onOpenExpression: (expressionUuid: string) => void
  onOpenGraph?: (graphUuid: string) => void
  onRevise?: (detail: ExpressionDetailView) => void
}

/** 表达详情弹窗外壳（供发现页、个人页等列表场景使用）。 */
export function ExpressionDetailModal({
  expressionUuid,
  currentUserUuid,
  onClose,
  onOpenExpression,
  onOpenGraph,
  onRevise,
}: Props) {
  const detail = useQuery({
    queryKey: expressionKeys.detail(expressionUuid ?? ''),
    queryFn: ({ signal }) => readExpressionDetail(expressionUuid!, signal),
    enabled: Boolean(expressionUuid),
  })

  return (
    <Dialog
      open={Boolean(expressionUuid)}
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
      eyebrow="表达详情"
      title={detail.data?.title || '表达全文'}
      description="阅读最终观点文本，并可按需展开依据行动、引用表达和 AI 推理对话过程。"
      className="max-h-[88dvh] w-[min(100%-32px,780px)] overflow-y-auto"
    >
      {expressionUuid && (
        <div className="mt-4">
          <ExpressionDetailBody
            key={expressionUuid}
            expressionUuid={expressionUuid}
            currentUserUuid={currentUserUuid}
            onAfterDelete={onClose}
            onOpenExpression={onOpenExpression}
            onOpenGraph={onOpenGraph}
            onRevise={onRevise}
            onNavigateAway={onClose}
          />
        </div>
      )}
    </Dialog>
  )
}
