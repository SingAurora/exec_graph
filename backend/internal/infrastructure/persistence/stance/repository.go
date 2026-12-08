// Package stance 实现表达下方任意人轻表态的 GORM 持久化仓储。
package stance

import (
	"context"
	"errors"
	"strings"
	"time"

	"github.com/singaurora/exec-graph/backend/internal/application/catalogue"
	"github.com/singaurora/exec-graph/backend/internal/application/identity"
	app "github.com/singaurora/exec-graph/backend/internal/application/stance"
	read "github.com/singaurora/exec-graph/backend/internal/infrastructure/persistence/catalogue"
	"github.com/singaurora/exec-graph/backend/internal/infrastructure/persistence/model"
	"github.com/singaurora/exec-graph/backend/internal/infrastructure/persistence/transaction"
	"github.com/singaurora/exec-graph/backend/internal/shared/fault"
	"github.com/singaurora/exec-graph/backend/internal/shared/id"
	"github.com/singaurora/exec-graph/backend/internal/shared/timezone"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

// Repository 提供基于 MySQL 的表态读写与事务控制。
type Repository struct{ db *gorm.DB }

// New 创建表态仓储。
func New(db *gorm.DB) *Repository { return &Repository{db: db} }

type stanceTx struct {
	db  *gorm.DB
	ctx context.Context
}

// Read 在无锁事务中执行表态列表查询。
func (r *Repository) Read(ctx context.Context, run func(app.Transaction) error) error {
	return run(&stanceTx{db: r.db.WithContext(ctx), ctx: ctx})
}

// Within 在认证锁保护下执行写表态或撤回表态。
func (r *Repository) Within(ctx context.Context, actor identity.Actor, run func(app.Transaction) error) error {
	return transaction.Within(ctx, r.db, actor, func(scope *transaction.Scope) error {
		return run(&stanceTx{db: scope.DB.WithContext(ctx), ctx: ctx})
	})
}

func (t *stanceTx) Target(nodeID string) (app.Target, error) {
	var node model.ActionNode
	if err := t.db.Where("uuid = ?", nodeID).Take(&node).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return app.Target{}, fault.New(fault.NotFound, "节点不存在")
		}
		return app.Target{}, err
	}
	var graph model.Graph
	if err := t.db.Where("uuid = ? AND deleted_at IS NULL", node.GraphUUID).Take(&graph).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return app.Target{}, fault.New(fault.NotFound, "行动图不存在或已删除")
		}
		return app.Target{}, err
	}
	var state model.DocumentState
	err := t.db.Where("node_uuid = ? AND kind = ?", nodeID, "expression").Take(&state).Error
	if errors.Is(err, gorm.ErrRecordNotFound) || state.EffectiveVersionUUID == nil {
		return app.Target{NodeID: node.UUID, GraphID: node.GraphUUID, AuthorID: node.AuthorUUID, HasExpression: false}, nil
	}
	if err != nil {
		return app.Target{}, err
	}
	var version model.DocumentVersion
	if err := t.db.Where("uuid = ?", *state.EffectiveVersionUUID).Take(&version).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return app.Target{NodeID: node.UUID, GraphID: node.GraphUUID, AuthorID: node.AuthorUUID, HasExpression: false}, nil
		}
		return app.Target{}, err
	}
	return app.Target{
		NodeID:        node.UUID,
		GraphID:       node.GraphUUID,
		AuthorID:      node.AuthorUUID,
		HasExpression: strings.TrimSpace(version.Markdown) != "",
	}, nil
}

func (t *stanceTx) List(nodeID string) (app.ListView, error) {
	var rows []model.ExpressionStance
	if err := t.db.Where("node_uuid = ?", nodeID).Order("created_at DESC, id DESC").Find(&rows).Error; err != nil {
		return app.ListView{}, err
	}
	userIDs := make([]string, 0, len(rows))
	for _, row := range rows {
		userIDs = append(userIDs, row.UserUUID)
	}
	profilesByID, err := read.New(t.db).ProfilesByID(t.ctx, userIDs)
	if err != nil {
		return app.ListView{}, err
	}
	out := app.ListView{Items: make([]app.View, 0, len(rows))}
	for _, row := range rows {
		var authorPtr *catalogue.ProfileView
		if profile, ok := profilesByID[row.UserUUID]; ok {
			copyProfile := profile
			authorPtr = &copyProfile
		}
		out.Items = append(out.Items, app.View{
			ID:        row.UUID,
			NodeID:    row.NodeUUID,
			UserID:    row.UserUUID,
			Author:    authorPtr,
			Stance:    row.Stance,
			Opinion:   row.Opinion,
			CreatedAt: timezone.InChina(row.CreatedAt),
			UpdatedAt: timezone.InChina(row.UpdatedAt),
		})
		switch row.Stance {
		case "adopt":
			out.Counts.Adopt++
		case "doubt":
			out.Counts.Doubt++
		case "reject":
			out.Counts.Reject++
		}
	}
	return out, nil
}

func (t *stanceTx) Upsert(graphID, nodeID, userID, stanceValue, opinion string, now time.Time) error {
	row := model.ExpressionStance{
		UUID:      id.New(),
		GraphUUID: graphID,
		NodeUUID:  nodeID,
		UserUUID:  userID,
		Stance:    stanceValue,
		Opinion:   opinion,
		CreatedAt: now,
		UpdatedAt: now,
	}
	return t.db.Clauses(clause.OnConflict{
		Columns:   []clause.Column{{Name: "node_uuid"}, {Name: "user_uuid"}},
		DoUpdates: clause.Assignments(map[string]any{"stance": stanceValue, "opinion": opinion, "updated_at": now}),
	}).Create(&row).Error
}

func (t *stanceTx) HasUserCitation(graphID, sourceNodeID, userID string) (bool, error) {
	var count int64
	err := t.db.Table("action_references AS r").
		Joins("JOIN action_nodes AS n ON n.uuid = r.target_node_uuid").
		Where("r.graph_uuid = ? AND r.source_node_uuid = ? AND r.kind = ? AND n.author_uuid = ?", graphID, sourceNodeID, "citation", userID).
		Limit(1).
		Count(&count).Error
	if err != nil {
		return false, err
	}
	return count > 0, nil
}

func (t *stanceTx) Remove(nodeID, userID string) error {
	return t.db.Where("node_uuid = ? AND user_uuid = ?", nodeID, userID).Delete(&model.ExpressionStance{}).Error
}
