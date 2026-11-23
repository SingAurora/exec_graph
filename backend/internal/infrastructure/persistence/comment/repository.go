// Package comment 持久化表达评论。
package comment

import (
	"context"
	"time"

	"github.com/singaurora/exec-graph/backend/internal/application/catalogue"
	app "github.com/singaurora/exec-graph/backend/internal/application/comment"
	"github.com/singaurora/exec-graph/backend/internal/application/identity"
	mediacatalogue "github.com/singaurora/exec-graph/backend/internal/infrastructure/persistence/catalogue"
	"github.com/singaurora/exec-graph/backend/internal/infrastructure/persistence/model"
	"github.com/singaurora/exec-graph/backend/internal/shared/constants"
	"github.com/singaurora/exec-graph/backend/internal/shared/fault"
	"github.com/singaurora/exec-graph/backend/internal/shared/id"
	"github.com/singaurora/exec-graph/backend/internal/shared/timezone"
	"gorm.io/gorm"
)

// Repository 提供表达评论的数据库实现。
type Repository struct{ db *gorm.DB }

// New 注入数据库。
func New(db *gorm.DB) *Repository { return &Repository{db: db} }

// List 读取表达来源节点下的评论并按正序分页。
func (r *Repository) List(ctx context.Context, nodeID string, page, size int, actorID string) (app.Page, error) {
	out := app.Page{Items: []app.CommentView{}, Page: page, PageSize: size}
	query := r.db.WithContext(ctx).Model(&model.ExpressionComment{}).Where("expression_node_uuid = ? AND deleted_at IS NULL", nodeID)
	if err := query.Count(&out.Total).Error; err != nil {
		return out, err
	}
	var rows []model.ExpressionComment
	if err := query.Order("created_at ASC, id ASC").Offset((page - 1) * size).Limit(size).Find(&rows).Error; err != nil {
		return out, err
	}
	if len(rows) == 0 {
		return out, nil
	}
	authorIDs := make([]string, 0, len(rows))
	for _, row := range rows {
		authorIDs = append(authorIDs, row.AuthorUUID)
	}
	var users []model.User
	if err := r.db.WithContext(ctx).Where("uuid IN ?", authorIDs).Find(&users).Error; err != nil {
		return out, err
	}
	byID := make(map[string]model.User, len(users))
	for _, user := range users {
		byID[user.UUID] = user
	}
	for _, row := range rows {
		out.Items = append(out.Items, view(row, byID[row.AuthorUUID], actorID))
	}
	return out, nil
}

// Create 校验表达来源和父评论后创建一条评论。
func (r *Repository) Create(ctx context.Context, actor identity.Actor, input app.CreateInput) (app.CommentView, error) {
	out := app.CommentView{}
	err := r.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		now := time.Now().UTC()
		var recent int64
		if err := tx.Model(&model.ExpressionComment{}).Where("author_uuid = ? AND created_at > ?", actor.UserID, now.Add(-time.Minute)).Count(&recent).Error; err != nil {
			return err
		}
		if recent >= constants.CommentRateLimit {
			return fault.New(fault.TooMany, "评论过于频繁，请稍后再试")
		}
		var node model.ActionNode
		if err := tx.Select("uuid", "graph_uuid").Where("uuid = ?", input.ExpressionNodeUUID).Take(&node).Error; err != nil {
			if err == gorm.ErrRecordNotFound {
				return fault.New(fault.Conflict, "表达节点不存在")
			}
			return err
		}
		var state model.DocumentState
		if err := tx.Where("node_uuid = ? AND kind = ?", node.UUID, "expression").Take(&state).Error; err != nil || state.EffectiveVersionUUID == nil {
			return fault.New(fault.Conflict, "表达节点还没有可评论的表达")
		}
		var version model.DocumentVersion
		if err := tx.Where("uuid = ?", *state.EffectiveVersionUUID).Take(&version).Error; err != nil || version.Mode != "update" || version.Markdown == "" {
			return fault.New(fault.Conflict, "表达节点还没有可评论的表达")
		}
		var parent *string
		if input.ParentUUID != "" {
			var parentRow model.ExpressionComment
			if err := tx.Where("uuid = ? AND expression_node_uuid = ? AND deleted_at IS NULL", input.ParentUUID, node.UUID).Take(&parentRow).Error; err != nil {
				return fault.New(fault.Invalid, "回复的评论不存在")
			}
			parent = &parentRow.UUID
		}
		row := model.ExpressionComment{UUID: id.New(), GraphUUID: node.GraphUUID, ExpressionNodeUUID: node.UUID, ExpressionVersionUUID: state.EffectiveVersionUUID, ParentUUID: parent, AuthorUUID: actor.UserID, Body: input.Body, CreatedAt: now, UpdatedAt: now}
		if err := tx.Create(&row).Error; err != nil {
			return err
		}
		var user model.User
		if err := tx.Where("uuid = ?", actor.UserID).Take(&user).Error; err != nil {
			return err
		}
		out = view(row, user, actor.UserID)
		return nil
	})
	return out, err
}

// Delete 只删除作者自己的评论，保留逻辑删除记录。
func (r *Repository) Delete(ctx context.Context, actorID, commentID string) error {
	now := time.Now().UTC()
	result := r.db.WithContext(ctx).Model(&model.ExpressionComment{}).Where("uuid = ? AND author_uuid = ? AND deleted_at IS NULL", commentID, actorID).Updates(map[string]any{"deleted_at": now, "updated_at": now})
	if result.Error != nil {
		return result.Error
	}
	if result.RowsAffected == 0 {
		return fault.New(fault.Conflict, "评论不存在或不能删除")
	}
	return nil
}

func view(row model.ExpressionComment, user model.User, actorID string) app.CommentView {
	out := app.CommentView{UUID: row.UUID, ExpressionNodeUUID: row.ExpressionNodeUUID, Body: row.Body, CreatedAt: timezone.InChina(row.CreatedAt), CanDelete: actorID != "" && actorID == row.AuthorUUID}
	if row.ParentUUID != nil {
		out.ParentUUID = *row.ParentUUID
	}
	if user.UUID != "" {
		avatar := ""
		if value := mediacatalogue.MediaURL(user.AvatarAssetUUID); value != nil {
			avatar = *value
		}
		out.Author = &catalogue.ProfileView{ID: user.UUID, Name: user.Name, Avatar: avatar}
	}
	return out
}
