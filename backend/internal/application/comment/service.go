// Package comment 实现表达来源节点下的轻量评论。
package comment

import (
	"context"
	"strings"
	"unicode/utf8"

	"github.com/singaurora/exec-graph/backend/internal/application/identity"
	"github.com/singaurora/exec-graph/backend/internal/shared/constants"
	"github.com/singaurora/exec-graph/backend/internal/shared/fault"
	"github.com/singaurora/exec-graph/backend/internal/shared/id"
)

// Service 实现评论用例。
type Service struct{ store Store }

// New 创建评论服务。
func New(store Store) *Service { return &Service{store: store} }

// List 返回表达来源节点下的一页评论；未登录时仍可读取，但不能删除。
func (s *Service) List(ctx context.Context, actorID string, input ListInput) (Page, error) {
	if !id.Valid(input.ExpressionNodeUUID) {
		return Page{}, fault.New(fault.Invalid, "表达节点不合法")
	}
	page := input.Page
	if page < 1 {
		page = 1
	}
	size := input.PageSize
	if size < 1 {
		size = constants.CommentPageSize
	}
	if size > constants.CommentPageSize {
		size = constants.CommentPageSize
	}
	return s.store.List(ctx, input.ExpressionNodeUUID, page, size, actorID)
}

// Create 创建评论；正文只允许纯文本并限制 500 字。
func (s *Service) Create(ctx context.Context, actor identity.Actor, input CreateInput) (CommentView, error) {
	body := strings.TrimSpace(input.Body)
	if !id.Valid(input.ExpressionNodeUUID) || (input.ParentUUID != "" && !id.Valid(input.ParentUUID)) || body == "" || utf8.RuneCountInString(body) > constants.CommentBodyLimit {
		return CommentView{}, fault.New(fault.Invalid, "评论内容不合法")
	}
	input.Body = body
	return s.store.Create(ctx, actor, input)
}

// Delete 只能删除自己的评论。
func (s *Service) Delete(ctx context.Context, actor identity.Actor, input DeleteInput) error {
	if !id.Valid(input.CommentUUID) {
		return fault.New(fault.Invalid, "评论标识不合法")
	}
	return s.store.Delete(ctx, actor.UserID, input.CommentUUID)
}
