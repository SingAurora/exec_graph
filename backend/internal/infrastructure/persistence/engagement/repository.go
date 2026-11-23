// Package engagement 聚合表达点赞和评论数量。
package engagement

import (
	"context"

	app "github.com/singaurora/exec-graph/backend/internal/application/engagement"
	"github.com/singaurora/exec-graph/backend/internal/infrastructure/persistence/model"
	"gorm.io/gorm"
)

// Repository 提供互动统计查询。
type Repository struct{ db *gorm.DB }

// New 注入数据库。
func New(db *gorm.DB) *Repository { return &Repository{db: db} }

// Stats 批量统计点赞和未删除评论，缺失节点返回 0。
func (r *Repository) Stats(ctx context.Context, nodeIDs []string) ([]app.Stat, error) {
	byID := make(map[string]*app.Stat, len(nodeIDs))
	for _, nodeID := range nodeIDs {
		byID[nodeID] = &app.Stat{ExpressionNodeUUID: nodeID}
	}
	if len(nodeIDs) == 0 {
		return []app.Stat{}, nil
	}
	var likeRows []struct {
		ExpressionNodeUUID string
		Count              int64
	}
	if err := r.db.WithContext(ctx).Model(&model.ExpressionLike{}).Select("expression_node_uuid, COUNT(*) AS count").Where("expression_node_uuid IN ?", nodeIDs).Group("expression_node_uuid").Scan(&likeRows).Error; err != nil {
		return nil, err
	}
	for _, row := range likeRows {
		if stat := byID[row.ExpressionNodeUUID]; stat != nil {
			stat.LikeCount = row.Count
		}
	}
	var commentRows []struct {
		ExpressionNodeUUID string
		Count              int64
	}
	if err := r.db.WithContext(ctx).Model(&model.ExpressionComment{}).Select("expression_node_uuid, COUNT(*) AS count").Where("expression_node_uuid IN ? AND deleted_at IS NULL", nodeIDs).Group("expression_node_uuid").Scan(&commentRows).Error; err != nil {
		return nil, err
	}
	for _, row := range commentRows {
		if stat := byID[row.ExpressionNodeUUID]; stat != nil {
			stat.CommentCount = row.Count
		}
	}
	out := make([]app.Stat, 0, len(nodeIDs))
	for _, nodeID := range nodeIDs {
		out = append(out, *byID[nodeID])
	}
	return out, nil
}
