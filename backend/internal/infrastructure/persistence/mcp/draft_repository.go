package mcp

import (
	"context"
	"errors"

	app "github.com/singaurora/exec-graph/backend/internal/application/mcp"
	"github.com/singaurora/exec-graph/backend/internal/infrastructure/persistence/model"
	"github.com/singaurora/exec-graph/backend/internal/shared/fault"
	"gorm.io/gorm"
)

// DraftRepository 封装 mcp_drafts 表读写。
type DraftRepository struct {
	db *gorm.DB
}

// NewDraftRepository 创建 MCP 草稿仓储。
func NewDraftRepository(db *gorm.DB) *DraftRepository {
	return &DraftRepository{db: db}
}

// Upsert 新增或覆盖更新当前用户的指定 MCP 草稿。
func (r *DraftRepository) Upsert(ctx context.Context, draft app.StoredDraft) (app.StoredDraft, error) {
	var existing model.MCPDraft
	err := r.db.WithContext(ctx).
		Where("uuid = ? AND user_uuid = ?", draft.UUID, draft.UserUUID).
		First(&existing).Error
	if err == nil {
		updates := map[string]any{
			"mode":         draft.Mode,
			"target_uuid":  draft.TargetUUID,
			"graph_uuid":   draft.GraphUUID,
			"title":        draft.Title,
			"payload_json": draft.PayloadJSON,
			"client_model": draft.ClientModel,
			"updated_at":   draft.UpdatedAt,
		}
		if err := r.db.WithContext(ctx).Model(&model.MCPDraft{}).Where("id = ?", existing.ID).Updates(updates).Error; err != nil {
			return app.StoredDraft{}, err
		}
		existing.Mode = draft.Mode
		existing.TargetUUID = draft.TargetUUID
		existing.GraphUUID = draft.GraphUUID
		existing.Title = draft.Title
		existing.PayloadJSON = draft.PayloadJSON
		existing.ClientModel = draft.ClientModel
		existing.UpdatedAt = draft.UpdatedAt
		return toStoredDraft(existing), nil
	}
	if !errors.Is(err, gorm.ErrRecordNotFound) {
		return app.StoredDraft{}, err
	}
	row := model.MCPDraft{
		UUID:        draft.UUID,
		UserUUID:    draft.UserUUID,
		Kind:        draft.Kind,
		Mode:        draft.Mode,
		TargetUUID:  draft.TargetUUID,
		GraphUUID:   draft.GraphUUID,
		Title:       draft.Title,
		PayloadJSON: draft.PayloadJSON,
		ClientModel: draft.ClientModel,
		CreatedAt:   draft.CreatedAt,
		UpdatedAt:   draft.UpdatedAt,
	}
	if err := r.db.WithContext(ctx).Create(&row).Error; err != nil {
		return app.StoredDraft{}, err
	}
	return toStoredDraft(row), nil
}

// FindByUUID 按归属读取单条草稿。
func (r *DraftRepository) FindByUUID(ctx context.Context, userUUID, draftUUID string) (app.StoredDraft, error) {
	var row model.MCPDraft
	err := r.db.WithContext(ctx).
		Where("uuid = ? AND user_uuid = ?", draftUUID, userUUID).
		First(&row).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return app.StoredDraft{}, fault.New(fault.NotFound, "草稿不存在或已发布")
	}
	if err != nil {
		return app.StoredDraft{}, err
	}
	return toStoredDraft(row), nil
}

// ListByUser 按最近更新时间倒序读取用户全部待发布草稿。
func (r *DraftRepository) ListByUser(ctx context.Context, userUUID string) ([]app.StoredDraft, error) {
	var rows []model.MCPDraft
	err := r.db.WithContext(ctx).
		Where("user_uuid = ?", userUUID).
		Order("updated_at DESC, id DESC").
		Find(&rows).Error
	if err != nil {
		return nil, err
	}
	out := make([]app.StoredDraft, 0, len(rows))
	for _, row := range rows {
		out = append(out, toStoredDraft(row))
	}
	return out, nil
}

// Delete 删除用户指定草稿。
func (r *DraftRepository) Delete(ctx context.Context, userUUID, draftUUID string) error {
	res := r.db.WithContext(ctx).
		Where("uuid = ? AND user_uuid = ?", draftUUID, userUUID).
		Delete(&model.MCPDraft{})
	if res.Error != nil {
		return res.Error
	}
	if res.RowsAffected == 0 {
		return fault.New(fault.NotFound, "草稿不存在或已删除")
	}
	return nil
}

func toStoredDraft(row model.MCPDraft) app.StoredDraft {
	return app.StoredDraft{
		UUID:        row.UUID,
		UserUUID:    row.UserUUID,
		Kind:        row.Kind,
		Mode:        row.Mode,
		TargetUUID:  row.TargetUUID,
		GraphUUID:   row.GraphUUID,
		Title:       row.Title,
		PayloadJSON: row.PayloadJSON,
		ClientModel: row.ClientModel,
		CreatedAt:   row.CreatedAt,
		UpdatedAt:   row.UpdatedAt,
	}
}
