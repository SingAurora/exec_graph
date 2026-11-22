package comment

import (
	"context"
	"time"

	"github.com/singaurora/exec-graph/backend/internal/application/catalogue"
	"github.com/singaurora/exec-graph/backend/internal/application/identity"
)

// CommentView 是表达评论的公开结构。
type CommentView struct {
	UUID               string                 `json:"uuid"`
	ExpressionNodeUUID string                 `json:"expressionNodeUuid"`
	ParentUUID         string                 `json:"parentUuid,omitempty"`
	Body               string                 `json:"body"`
	Author             *catalogue.ProfileView `json:"author,omitempty"`
	CreatedAt          time.Time              `json:"createdAt"`
	CanDelete          bool                   `json:"canDelete"`
}

// Page 是评论列表的一页，按发布时间正序。
type Page struct {
	Items    []CommentView `json:"items"`
	Total    int64         `json:"total"`
	Page     int           `json:"page"`
	PageSize int           `json:"pageSize"`
}

// ListInput 指定表达来源节点和分页。
type ListInput struct {
	ExpressionNodeUUID string
	Page               int
	PageSize           int
}

// CreateInput 提交一条评论或一层回复。
type CreateInput struct {
	ExpressionNodeUUID string `json:"expressionNodeUuid"`
	ParentUUID         string `json:"parentUuid,omitempty"`
	Body               string `json:"body"`
}

// DeleteInput 删除自己的评论。
type DeleteInput struct {
	CommentUUID string `json:"commentUuid"`
}

// Store 提供评论读取、创建和删除。
type Store interface {
	List(context.Context, string, int, int, string) (Page, error)
	Create(context.Context, identity.Actor, CreateInput) (CommentView, error)
	Delete(context.Context, string, string) error
}
