// Package engagement 汇总表达列表需要的轻量互动数量。
package engagement

import (
	"context"

	"github.com/singaurora/exec-graph/backend/internal/shared/fault"
	"github.com/singaurora/exec-graph/backend/internal/shared/id"
)

// Service 读取表达互动统计。
type Service struct{ store Store }

// New 创建互动统计服务。
func New(store Store) *Service { return &Service{store: store} }

// List 返回给定表达来源节点的点赞和评论数量；最多一次查询 100 个。
func (s *Service) List(ctx context.Context, nodeIDs []string) ([]Stat, error) {
	unique := make([]string, 0, len(nodeIDs))
	seen := make(map[string]bool, len(nodeIDs))
	for _, nodeID := range nodeIDs {
		if !id.Valid(nodeID) {
			return nil, fault.New(fault.Invalid, "表达节点不合法")
		}
		if !seen[nodeID] {
			seen[nodeID] = true
			unique = append(unique, nodeID)
		}
	}
	if len(unique) > 100 {
		return nil, fault.New(fault.Invalid, "一次最多查询 100 个表达节点")
	}
	return s.store.Stats(ctx, unique)
}
