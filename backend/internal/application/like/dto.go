package like

import (
	"context"

	"github.com/singaurora/exec-graph/backend/internal/application/identity"
)

// View 返回一条表达的点赞状态和总数。
type View struct {
	ExpressionNodeUUID string `json:"expressionNodeUuid"`
	Liked              bool   `json:"liked"`
	Count              int64  `json:"count"`
}

// SetInput 显式设置当前用户的点赞状态。
type SetInput struct {
	ExpressionNodeUUID string `json:"expressionNodeUuid"`
	Liked              bool   `json:"liked"`
}

// Store 提供点赞读取和写入。
type Store interface {
	Get(context.Context, string, string) (View, error)
	Set(context.Context, identity.Actor, SetInput) (View, error)
}
