// Package like 持久化表达点赞。
package like

import (
	"context"
	"time"

	"github.com/singaurora/exec-graph/backend/internal/application/identity"
	app "github.com/singaurora/exec-graph/backend/internal/application/like"
	"github.com/singaurora/exec-graph/backend/internal/infrastructure/persistence/model"
	"github.com/singaurora/exec-graph/backend/internal/shared/fault"
	"github.com/singaurora/exec-graph/backend/internal/shared/id"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

// Repository 提供点赞的数据库实现。
type Repository struct{ db *gorm.DB }

// New 注入数据库。
func New(db *gorm.DB) *Repository { return &Repository{db: db} }

// Get 统计点赞数并判断当前用户状态。
func (r *Repository) Get(ctx context.Context, nodeID, actorID string) (app.View, error) {
	var count int64
	if err := r.db.WithContext(ctx).Model(&model.ExpressionLike{}).Where("expression_node_uuid = ?", nodeID).Count(&count).Error; err != nil {
		return app.View{}, err
	}
	liked := false
	if actorID != "" {
		var n int64
		if err := r.db.WithContext(ctx).Model(&model.ExpressionLike{}).Where("expression_node_uuid = ? AND user_uuid = ?", nodeID, actorID).Count(&n).Error; err != nil {
			return app.View{}, err
		}
		liked = n > 0
	}
	return app.View{ExpressionNodeUUID: nodeID, Liked: liked, Count: count}, nil
}

// Set 使用唯一索引保证一个用户对一条表达只有一个赞。
func (r *Repository) Set(ctx context.Context, actor identity.Actor, input app.SetInput) (app.View, error) {
	err := r.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		var node model.ActionNode
		if err := tx.Select("uuid", "graph_uuid").Where("uuid = ?", input.ExpressionNodeUUID).Take(&node).Error; err != nil {
			if err == gorm.ErrRecordNotFound {
				return fault.New(fault.Conflict, "表达节点不存在")
			}
			return err
		}
		var state model.DocumentState
		if err := tx.Where("node_uuid = ? AND kind = ?", node.UUID, "expression").Take(&state).Error; err != nil || state.EffectiveVersionUUID == nil {
			return fault.New(fault.Conflict, "表达节点还没有可点赞的表达")
		}
		if input.Liked {
			row := model.ExpressionLike{UUID: id.New(), GraphUUID: node.GraphUUID, ExpressionNodeUUID: node.UUID, UserUUID: actor.UserID, CreatedAt: time.Now().UTC()}
			if err := tx.Clauses(clause.OnConflict{Columns: []clause.Column{{Name: "expression_node_uuid"}, {Name: "user_uuid"}}, DoNothing: true}).Create(&row).Error; err != nil {
				return err
			}
		} else {
			if err := tx.Where("expression_node_uuid = ? AND user_uuid = ?", node.UUID, actor.UserID).Delete(&model.ExpressionLike{}).Error; err != nil {
				return err
			}
		}
		return nil
	})
	if err != nil {
		return app.View{}, err
	}
	return r.Get(ctx, input.ExpressionNodeUUID, actor.UserID)
}
