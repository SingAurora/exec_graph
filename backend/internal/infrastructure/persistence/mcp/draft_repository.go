package mcp

import (
	"context"
	"encoding/json"
	"errors"
	"regexp"
	"strings"
	"time"

	app "github.com/singaurora/exec-graph/backend/internal/application/mcp"
	"github.com/singaurora/exec-graph/backend/internal/infrastructure/persistence/media"
	"github.com/singaurora/exec-graph/backend/internal/infrastructure/persistence/model"
	"github.com/singaurora/exec-graph/backend/internal/shared/fault"
	"github.com/singaurora/exec-graph/backend/internal/shared/id"
	"gorm.io/gorm"
)

var draftMarkdownAssetPattern = regexp.MustCompile(`(?i)(?:asset:|/api/commands/media/file\?[^\s)"']*assetUuid=)([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})`)

// DraftRepository 封装 mcp_drafts 表读写及草稿配图生命周期绑定与回收。
type DraftRepository struct {
	db *gorm.DB
}

// NewDraftRepository 创建 MCP 草稿仓储。
func NewDraftRepository(db *gorm.DB) *DraftRepository {
	return &DraftRepository{db: db}
}

// Upsert 新增或覆盖更新当前用户的指定 MCP 草稿，并在同一事务中同步绑定新传配图、标删被撤掉的草稿专属旧图。
func (r *DraftRepository) Upsert(ctx context.Context, draft app.StoredDraft) (app.StoredDraft, error) {
	var out app.StoredDraft
	err := r.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		var existing model.MCPDraft
		err := tx.Where("uuid = ? AND user_uuid = ?", draft.UUID, draft.UserUUID).First(&existing).Error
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
			if err := tx.Model(&model.MCPDraft{}).Where("id = ?", existing.ID).Updates(updates).Error; err != nil {
				return err
			}
			existing.Mode = draft.Mode
			existing.TargetUUID = draft.TargetUUID
			existing.GraphUUID = draft.GraphUUID
			existing.Title = draft.Title
			existing.PayloadJSON = draft.PayloadJSON
			existing.ClientModel = draft.ClientModel
			existing.UpdatedAt = draft.UpdatedAt
			out = toStoredDraft(existing)
		} else if errors.Is(err, gorm.ErrRecordNotFound) {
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
			if err := tx.Create(&row).Error; err != nil {
				return err
			}
			out = toStoredDraft(row)
		} else {
			return err
		}
		return syncDraftAssets(tx, draft)
	})
	if err != nil {
		return app.StoredDraft{}, err
	}
	return out, nil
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

// Delete 放弃并删除用户指定草稿，同时将其独占的未发布配图标记为待回收（不影响已发布内容的老图）。
func (r *DraftRepository) Delete(ctx context.Context, userUUID, draftUUID string) error {
	return r.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		res := tx.Where("uuid = ? AND user_uuid = ?", draftUUID, userUUID).Delete(&model.MCPDraft{})
		if res.Error != nil {
			return res.Error
		}
		if res.RowsAffected == 0 {
			return fault.New(fault.NotFound, "草稿不存在或已删除")
		}
		return media.MarkDraftAssetsDeleted(tx, userUUID, draftUUID)
	})
}

// DeleteAfterPublish 在草稿成功发布后移除草稿行；观点草稿独享的新图过户给正式观点，其余残余草稿图标记待回收。
func (r *DraftRepository) DeleteAfterPublish(ctx context.Context, userUUID, draftUUID, targetType, targetUUID string) error {
	return r.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if targetType == "expression" && id.Valid(targetUUID) {
			now := time.Now().UTC()
			if err := tx.Model(&model.MediaAsset{}).
				Where("owner_uuid = ? AND attached_type = ? AND attached_uuid = ? AND status = 'ready' AND deleted_at IS NULL", userUUID, "draft", draftUUID).
				Updates(map[string]any{
					"attached_type": "expression",
					"attached_uuid": targetUUID,
					"updated_at":    now,
				}).Error; err != nil {
				return err
			}
		} else {
			if err := media.MarkDraftAssetsDeleted(tx, userUUID, draftUUID); err != nil {
				return err
			}
		}
		return tx.Where("uuid = ? AND user_uuid = ?", draftUUID, userUUID).Delete(&model.MCPDraft{}).Error
	})
}

func syncDraftAssets(tx *gorm.DB, draft app.StoredDraft) error {
	referenced := extractDraftAssetUUIDs(draft)
	refSet := make(map[string]struct{}, len(referenced))
	for _, assetID := range referenced {
		refSet[assetID] = struct{}{}
	}

	// 只绑定当前草稿新上传（未绑定）或已归属本草稿的资产，绝不抢占已发布行动的原有图片。
	if len(referenced) > 0 {
		var bindable []string
		if err := tx.Model(&model.MediaAsset{}).
			Where("owner_uuid = ? AND uuid IN ? AND status = 'ready' AND deleted_at IS NULL", draft.UserUUID, referenced).
			Where("attached_uuid IS NULL OR (attached_type = 'draft' AND attached_uuid = ?)", draft.UUID).
			Pluck("uuid", &bindable).Error; err != nil {
			return err
		}
		if len(bindable) > 0 {
			if err := media.BindAssets(tx, draft.UserUUID, "draft", draft.UUID, bindable); err != nil {
				return err
			}
		}
	}

	// 覆盖更新草稿时，把此前绑定在本草稿但本次已移除的旧图立刻标记为待回收。
	var currentDraftAssets []string
	if err := tx.Model(&model.MediaAsset{}).
		Where("owner_uuid = ? AND attached_type = 'draft' AND attached_uuid = ? AND status <> 'deleted'", draft.UserUUID, draft.UUID).
		Pluck("uuid", &currentDraftAssets).Error; err != nil {
		return err
	}
	var removed []string
	for _, assetID := range currentDraftAssets {
		if _, kept := refSet[assetID]; !kept {
			removed = append(removed, assetID)
		}
	}
	if len(removed) > 0 {
		return media.MarkAssetsDeleted(tx, draft.UserUUID, removed)
	}
	return nil
}

func extractDraftAssetUUIDs(draft app.StoredDraft) []string {
	seen := map[string]struct{}{}
	var out []string
	add := func(raw string) {
		uid := strings.ToLower(strings.TrimSpace(raw))
		if !id.Valid(uid) {
			return
		}
		if _, ok := seen[uid]; ok {
			return
		}
		seen[uid] = struct{}{}
		out = append(out, uid)
	}
	scanMarkdown := func(md string) {
		for _, m := range draftMarkdownAssetPattern.FindAllStringSubmatch(md, -1) {
			if len(m) >= 2 {
				add(m[1])
			}
		}
	}

	switch draft.Kind {
	case app.DraftKindAction:
		var payload app.SaveActionDraftInput
		if err := json.Unmarshal([]byte(draft.PayloadJSON), &payload); err == nil {
			for _, img := range payload.Images {
				add(img.AssetUUID)
			}
			scanMarkdown(payload.Markdown)
		}
	case app.DraftKindExpression:
		var payload app.SaveExpressionDraftInput
		if err := json.Unmarshal([]byte(draft.PayloadJSON), &payload); err == nil {
			scanMarkdown(payload.Markdown)
		}
	}
	return out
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
