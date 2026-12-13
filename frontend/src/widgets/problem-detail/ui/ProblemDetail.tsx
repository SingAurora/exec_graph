import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { followingTabKeys } from '../../../entities/following/api/following'
import { readProblemNotifications } from '../../../entities/notification/api/notifications'
import { setCurrentRouteTitle } from '../../../shared/lib/navigation'
import type { ActionDocumentMode, ActionNode } from '../../../entities/expression/model/node-types'
import {
  problemKeys,
  readProblem,
  readProblemAnswers,
  submitProblemAnswer,
  updateProblem,
} from '../../../entities/problem/api/problems'
import type {
  ProblemAnswerPage,
  ProblemAnswerView,
  ProblemView,
} from '../../../entities/problem/model/types'
import type { Graph } from '../../../entities/graph/model/types'
import type { UserProfile } from '../../../entities/profile/model/types'
import { CreateProblemDialog, type ProblemFormValues } from '../../../features/problem/ui/CreateProblemDialog'
import { FollowButton } from '../../../features/follow/ui/FollowButton'
import { ListSkeleton } from '../../../shared/ui/ListSkeleton'
import { ProblemAnswerCard } from './ProblemAnswerCard'
import { ProblemDetailContent } from './ProblemDetailContent'

export { ProblemAnswerCard, ProblemDetailContent }

export type ProblemDetailProps = {
  graph?: Graph
  problemUuid: string
  embedded?: boolean
  submitNodeUuid?: string
  actions: ActionNode[]
  users: UserProfile[]
  currentUserUuid: string
  following?: boolean
  throughUpdateUuid?: string
  onSetProblemFollow?: (following: boolean) => boolean | Promise<boolean>
  onOpenNode: (nodeUuid: string, mode?: ActionDocumentMode) => void
  onHoverNode?: (nodeUuid: string | null) => void
  onEditExpressionForProblem: (problemUuid: string, node: ActionNode) => void
  onConsumeSubmitNode?: () => void
  onRequireLogin?: () => void
}

/** 问题详情容器组件：协调数据读取、规则修改、回应提交与发布表达后的自动 AI 评审。 */
export function ProblemDetail({
  problemUuid,
  embedded = false,
  submitNodeUuid,
  actions,
  currentUserUuid,
  following = false,
  throughUpdateUuid,
  onSetProblemFollow,
  onOpenNode,
  onHoverNode,
  onEditExpressionForProblem,
  onConsumeSubmitNode,
}: ProblemDetailProps) {
  const client = useQueryClient()
  const [page, setPage] = useState(1)
  const [editOpen, setEditOpen] = useState(false)
  const [submitError, setSubmitError] = useState('')
  const [latestResult, setLatestResult] = useState<ProblemAnswerView>()
  const handledAutoSubmitRef = useRef<string>('')
  const handledReadRef = useRef<string>('')

  const problemQuery = useQuery<ProblemView>({
    queryKey: problemKeys.detail(problemUuid),
    queryFn: ({ signal }) => readProblem(problemUuid, signal),
    enabled: Boolean(problemUuid),
  })

  useEffect(() => {
    if (problemQuery.data?.title) setCurrentRouteTitle(problemQuery.data.title)
  }, [problemQuery.data?.title])
  const answersQuery = useQuery<ProblemAnswerPage>({
    queryKey: problemKeys.answers(problemUuid, page),
    queryFn: ({ signal }) => readProblemAnswers(problemUuid, page, 30, signal),
    enabled: Boolean(problemUuid),
  })

  const readMutation = useMutation({
    meta: { skipFirstLevelInvalidate: true },
    mutationFn: (notificationUuid: string) => readProblemNotifications(problemUuid, notificationUuid),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: followingTabKeys.problems(currentUserUuid) })
      void client.invalidateQueries({ queryKey: ['notifications', 'unread'] })
    },
  })
  const readUpdates = readMutation.mutate
  const detailReady = problemQuery.data?.uuid === problemUuid && answersQuery.isSuccess
  useEffect(() => {
    if (!currentUserUuid || !detailReady || !throughUpdateUuid || handledReadRef.current === throughUpdateUuid) return
    handledReadRef.current = throughUpdateUuid
    readUpdates(throughUpdateUuid)
  }, [currentUserUuid, detailReady, readUpdates, throughUpdateUuid])

  const refreshProblem = (graphUuid?: string) => {
    void client.invalidateQueries({ queryKey: problemKeys.detail(problemUuid) })
    void client.invalidateQueries({ queryKey: ['problems', 'answers', problemUuid] })
    if (graphUuid) {
      void client.invalidateQueries({ queryKey: ['problems', 'list', graphUuid] })
    }
  }

  const updateMutation = useMutation({
    mutationFn: (values: ProblemFormValues) => {
      const current = problemQuery.data
      if (!current) throw new Error('问题不存在')
      return updateProblem({
        problemUuid: current.uuid,
        expectedVersion: current.version,
        ...values,
      })
    },
    onSuccess(updated) {
      setEditOpen(false)
      client.setQueryData(problemKeys.detail(updated.uuid), updated)
      refreshProblem(updated.graphUuid)
    },
  })

  const submitMutation = useMutation({
    mutationFn: (nodeUuid: string) => submitProblemAnswer({ problemUuid, nodeUuid }),
    onSuccess(result) {
      setSubmitError('')
      setLatestResult(result)
      refreshProblem(result.graphUuid)
      onConsumeSubmitNode?.()
    },
    onError(cause) {
      setSubmitError(cause instanceof Error ? cause.message : 'AI 评审提交失败，请重试')
    },
  })

  const triggerSubmitRef = useRef(submitMutation.mutate)
  useEffect(() => {
    triggerSubmitRef.current = submitMutation.mutate
  }, [submitMutation.mutate])

  useEffect(() => {
    if (!currentUserUuid || !problemUuid || !submitNodeUuid) return
    const key = `${problemUuid}:${submitNodeUuid}`
    if (handledAutoSubmitRef.current === key) return
    handledAutoSubmitRef.current = key
    triggerSubmitRef.current(submitNodeUuid)
  }, [currentUserUuid, problemUuid, submitNodeUuid])

  if (problemQuery.isLoading || answersQuery.isLoading) {
    return (
      <div className={embedded ? 'pt-2' : 'mx-auto max-w-[860px] pt-6'}>
        <ListSkeleton rows={embedded ? 4 : 5} />
      </div>
    )
  }

  if (problemQuery.isError || !problemQuery.data) {
    return (
      <div className="empty-state">
        <p>{problemQuery.error instanceof Error ? problemQuery.error.message : '问题不存在或已删除'}</p>
      </div>
    )
  }

  const problem = problemQuery.data
  const answers = answersQuery.data ?? { items: [], total: 0, page: 1, pageSize: 30, hasMore: false }

  return (
    <>
      <ProblemDetailContent
        problem={problem}
        answers={answers}
        actions={actions}
        currentUserUuid={currentUserUuid}
        embedded={embedded}
        submittingReview={submitMutation.isPending}
        submitError={submitError}
        latestResult={latestResult}
        onEditRule={() => setEditOpen(true)}
        followAction={currentUserUuid && onSetProblemFollow ? (
          <FollowButton kind="problem" name={problem.title} following={following} onChange={onSetProblemFollow} />
        ) : undefined}
        onOpenNode={onOpenNode}
        onHoverNode={onHoverNode}
        onEditExpressionForProblem={(node) => onEditExpressionForProblem(problem.uuid, node)}
        onRetrySubmit={submitNodeUuid ? () => submitMutation.mutate(submitNodeUuid) : undefined}
        onPageChange={setPage}
      />

      {editOpen && (
        <CreateProblemDialog
          problem={problem}
          onClose={() => setEditOpen(false)}
          onSubmit={async (values) => {
            await updateMutation.mutateAsync(values)
          }}
        />
      )}
    </>
  )
}
