// Package notification 实现问题、引用通知及已读操作。
package notification

import (
	"context"

	"github.com/singaurora/exec-graph/backend/internal/application/identity"
	"github.com/singaurora/exec-graph/backend/internal/shared/constants"
	"github.com/singaurora/exec-graph/backend/internal/shared/fault"
	"github.com/singaurora/exec-graph/backend/internal/shared/id"
)

// Service 实现通知列表和已读操作。
type Service struct{ store Store }

// New 创建通知服务。
func New(store Store) *Service { return &Service{store: store} }

// List 返回当前用户的通知；filter 为 all 或 unread。
func (s *Service) List(ctx context.Context, actor identity.Actor, filter string, page, size int) (Page, error) {
	if filter != "all" && filter != "unread" {
		filter = "all"
	}
	if page < 1 {
		page = 1
	}
	if size < 1 {
		size = constants.NotificationPageSize
	}
	if size > constants.NotificationPageSize {
		size = constants.NotificationPageSize
	}
	return s.store.List(ctx, actor.UserID, filter, page, size)
}

// SetRead 只修改当前用户自己的通知。
func (s *Service) SetRead(ctx context.Context, actor identity.Actor, input SetInput) error {
	if !id.Valid(input.NotificationUUID) {
		return fault.New(fault.Invalid, "通知标识不合法")
	}
	return s.store.SetRead(ctx, actor.UserID, input.NotificationUUID, input.Read)
}

// ReadAll 把当前用户某一类未读通知标记为已读。
func (s *Service) ReadAll(ctx context.Context, actor identity.Actor, input ReadAllInput) error {
	if input.Type != ExpressionPublished && input.Type != ProblemAnswerAccepted && input.Type != CitationCreated && input.Type != "problem_best_replaced" {
		return fault.New(fault.Invalid, "通知类型不合法")
	}
	return s.store.ReadAll(ctx, actor.UserID, input.Type)
}

// ReadProblem 标记当前用户已经看到的这批问题更新。
func (s *Service) ReadProblem(ctx context.Context, actor identity.Actor, input ReadProblemInput) error {
	if !id.Valid(input.ProblemUUID) || !id.Valid(input.ThroughNotificationUUID) {
		return fault.New(fault.Invalid, "问题更新标识不合法")
	}
	return s.store.ReadProblem(ctx, actor.UserID, input)
}
