// Package like 实现表达来源节点的点赞。
package like

import (
	"context"

	"github.com/singaurora/exec-graph/backend/internal/application/identity"
	"github.com/singaurora/exec-graph/backend/internal/shared/fault"
	"github.com/singaurora/exec-graph/backend/internal/shared/id"
)

// Service 实现点赞用例。
type Service struct{ store Store }

// New 创建点赞服务。
func New(store Store) *Service { return &Service{store: store} }

// Get 返回当前用户是否点过赞和总数；未登录时 liked 为 false。
func (s *Service) Get(ctx context.Context, actorID string, nodeID string) (View, error) {
	if !id.Valid(nodeID) {
		return View{}, fault.New(fault.Invalid, "表达节点不合法")
	}
	return s.store.Get(ctx, nodeID, actorID)
}

// Set 设置或取消点赞。
func (s *Service) Set(ctx context.Context, actor identity.Actor, input SetInput) (View, error) {
	if !id.Valid(input.ExpressionNodeUUID) {
		return View{}, fault.New(fault.Invalid, "表达节点不合法")
	}
	return s.store.Set(ctx, actor, input)
}
