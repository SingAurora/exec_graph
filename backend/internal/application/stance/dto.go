// Package stance 实现任意读者对节点表达的轻量态度表态（认可 / 质疑 / 反对 + 说明）。
package stance

import (
	"context"
	"time"

	"github.com/singaurora/exec-graph/backend/internal/application/catalogue"
	"github.com/singaurora/exec-graph/backend/internal/application/identity"
)

// SetInput 提交或更新当前用户对某节点表达的态度与说明。
type SetInput struct {
	NodeID  string `json:"nodeUuid"`
	Stance  string `json:"stance"`
	Opinion string `json:"opinion"`
}

// DeleteInput 撤回当前用户对某节点表达的表态。
type DeleteInput struct {
	NodeID string `json:"nodeUuid"`
}

// Counts 统计表达下各态度的表态人数。
type Counts struct {
	Adopt  int `json:"adopt"`
	Doubt  int `json:"doubt"`
	Reject int `json:"reject"`
}

// View 是公开展示的一条表达轻表态。
type View struct {
	ID        string                 `json:"uuid"`
	NodeID    string                 `json:"nodeUuid"`
	UserID    string                 `json:"userUuid"`
	Author    *catalogue.ProfileView `json:"author,omitempty"`
	Stance    string                 `json:"stance"`
	Opinion   string                 `json:"opinion"`
	CreatedAt time.Time              `json:"createdAt"`
	UpdatedAt time.Time              `json:"updatedAt"`
}

// ListView 返回节点表达下的表态列表及分态计数。
type ListView struct {
	Items  []View `json:"items"`
	Counts Counts `json:"counts"`
}

// Target 描述被表态节点的归属图、作者与是否已有非空表达。
type Target struct {
	NodeID        string
	GraphID       string
	AuthorID      string
	HasExpression bool
}

// Transaction 封装表态读写事务能力。
type Transaction interface {
	Target(nodeID string) (Target, error)
	HasUserCitation(graphID, sourceNodeID, userID string) (bool, error)
	List(nodeID string) (ListView, error)
	Upsert(graphID, nodeID, userID, stance, opinion string, now time.Time) error
	Remove(nodeID, userID string) error
}

// Store 提供只读查询与带认证锁的写事务。
type Store interface {
	Read(ctx context.Context, run func(Transaction) error) error
	Within(ctx context.Context, actor identity.Actor, run func(Transaction) error) error
}
