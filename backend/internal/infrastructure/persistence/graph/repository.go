// Package graph 实现图用例的 GORM 事务仓储。
package graph

import (
	"context"
	"time"

	"github.com/singaurora/exec-graph/backend/internal/application/catalogue"
	app "github.com/singaurora/exec-graph/backend/internal/application/graph"
	"github.com/singaurora/exec-graph/backend/internal/application/identity"
	read "github.com/singaurora/exec-graph/backend/internal/infrastructure/persistence/catalogue"
	"github.com/singaurora/exec-graph/backend/internal/infrastructure/persistence/media"
	"github.com/singaurora/exec-graph/backend/internal/infrastructure/persistence/model"
	"github.com/singaurora/exec-graph/backend/internal/infrastructure/persistence/transaction"
	"github.com/singaurora/exec-graph/backend/internal/shared/constants"
	"gorm.io/gorm"
)

// Repository 只持有组合根注入的数据库。
type Repository struct{ db *gorm.DB }

// New 创建图仓储。
func New(db *gorm.DB) *Repository { return &Repository{db: db} }

type graphTransaction struct{ *transaction.Scope }

// Within 向 application 提供同一事务内的图读写能力。
func (r *Repository) Within(ctx context.Context, actor identity.Actor, run func(app.Transaction) error) error {
	return transaction.Within(ctx, r.db, actor, func(scope *transaction.Scope) error { return run(&graphTransaction{scope}) })
}

func (t *graphTransaction) Lock(uuid string) (app.Snapshot, error) {
	row, err := t.LockGraph(uuid)
	if err != nil {
		return app.Snapshot{}, err
	}
	view, err := t.View(uuid)
	if err != nil {
		return app.Snapshot{}, err
	}
	var count int64
	if err := t.DB.Model(&model.Expression{}).Where("graph_uuid = ? AND deleted_at IS NULL", uuid).Count(&count).Error; err != nil {
		return app.Snapshot{}, err
	}
	var contributors []string
	// 同数量按首次发表时间和 UUID 排序，避免编辑资格随查询计划漂移。
	err = t.DB.Model(&model.Expression{}).Where("graph_uuid = ? AND deleted_at IS NULL", uuid).Group("author_uuid").Order("COUNT(*) DESC, MIN(created_at) ASC, author_uuid ASC").Limit(constants.GraphEditorContributorLimit).Pluck("author_uuid", &contributors).Error
	return app.Snapshot{View: view, NodeCount: uint32(count), TopContributorIDs: contributors, AvatarAssetID: row.AvatarAssetUUID, BackgroundAssetID: row.CoverAssetUUID}, err
}

func (t *graphTransaction) Create(view catalogue.GraphView) error {
	return t.DB.Create(&model.Graph{UUID: view.ID, OwnerUUID: view.OwnerID, Title: view.Title, Description: view.Description, DescriptionMarkdown: view.DescriptionMarkdown, NextNodeNumber: 1, Version: 1, CreatedAt: view.CreatedAt, UpdatedAt: view.UpdatedAt}).Error
}

func (t *graphTransaction) Update(input app.UpdateGraphInput) error {
	columns := []string{"Title", "Description", "AvatarAssetUUID", "CoverAssetUUID", "ExpressionPrompt", "DescriptionMarkdown", "Version", "UpdatedAt"}
	var previous model.Graph
	if err := t.DB.Select("avatar_asset_uuid", "cover_asset_uuid").Where("uuid = ?", input.GraphID).Take(&previous).Error; err != nil {
		return err
	}
	row := model.Graph{Title: input.Title, Description: input.Description, AvatarAssetUUID: input.AvatarAssetID, CoverAssetUUID: input.BackgroundAssetID, ExpressionPrompt: promptValue(input.ExpressionPrompt), DescriptionMarkdown: input.DescriptionMarkdown != nil && *input.DescriptionMarkdown, Version: input.ExpectedVersion + 1, UpdatedAt: time.Now().UTC()}
	if err := t.DB.Model(&model.Graph{}).Where("uuid = ?", input.GraphID).Select(columns).Updates(row).Error; err != nil {
		return err
	}
	assets := []string{}
	if input.AvatarAssetID != nil {
		assets = append(assets, *input.AvatarAssetID)
	}
	if input.BackgroundAssetID != nil {
		assets = append(assets, *input.BackgroundAssetID)
	}
	if err := media.BindAssets(t.DB, t.Actor.UserID, "graph", input.GraphID, assets); err != nil {
		return err
	}
	stale := []string{}
	keep := map[string]bool{}
	for _, id := range assets {
		keep[id] = true
	}
	for _, id := range []*string{previous.AvatarAssetUUID, previous.CoverAssetUUID} {
		if id != nil && !keep[*id] {
			stale = append(stale, *id)
		}
	}
	return media.MarkAssetsDeleted(t.DB, t.Actor.UserID, stale)
}

func (t *graphTransaction) Delete(uuid string) error {
	now := time.Now().UTC()
	if err := t.DB.Model(&model.Graph{}).Where("uuid = ?", uuid).Updates(model.Graph{DeletedAt: &now, UpdatedAt: now}).Error; err != nil {
		return err
	}
	if err := t.DB.Where("graph_uuid = ?", uuid).Delete(&model.GraphFollow{}).Error; err != nil {
		return err
	}
	problems := t.DB.Model(&model.GraphProblem{}).Select("uuid").Where("graph_uuid = ?", uuid)
	if err := t.DB.Where("problem_uuid IN (?)", problems).Delete(&model.ProblemFollow{}).Error; err != nil {
		return err
	}
	if err := t.DB.Where("graph_uuid = ?", uuid).Delete(&model.Notification{}).Error; err != nil {
		return err
	}
	return t.DB.Where("node_uuid IN (?)", t.DB.Model(&model.Expression{}).Select("uuid").Where("graph_uuid = ?", uuid)).Delete(&model.ProfileHighlight{}).Error
}

func (t *graphTransaction) View(uuid string) (catalogue.GraphView, error) {
	return read.New(t.DB).Graph(t.DB.Statement.Context, uuid)
}

func promptValue(value *string) string {
	if value == nil {
		return ""
	}
	return *value
}
