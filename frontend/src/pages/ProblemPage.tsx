import { ProblemDetail, type ProblemDetailProps } from '../widgets/problem-detail/ui/ProblemDetail'

/** 问题详情页只负责编排 widget，数据读取、回应与 AI 评审逻辑在 ProblemDetail 内完成。 */
export function ProblemPage(props: ProblemDetailProps) {
  return (
    <ProblemDetail {...props} />
  )
}
