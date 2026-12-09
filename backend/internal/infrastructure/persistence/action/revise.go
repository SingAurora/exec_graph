package action

import (
	notify "github.com/singaurora/exec-graph/backend/internal/application/notification"
	"time"

	app "github.com/singaurora/exec-graph/backend/internal/application/action"
	"github.com/singaurora/exec-graph/backend/internal/infrastructure/persistence/media"
	"github.com/singaurora/exec-graph/backend/internal/infrastructure/persistence/model"
	"github.com/singaurora/exec-graph/backend/internal/shared/fault"
	"github.com/singaurora/exec-graph/backend/internal/shared/id"
)

// UpdateObjective 更新当前节点的行动事实正文与配图关联并递增版本；不改动已发布的表达或引用关系。
func (t *actionTransaction) UpdateObjective(graphID, nodeID, title, markdown string, images []app.ImageInput, expectedVersion uint32, now time.Time) error {
	result := t.DB.Model(&model.ActionNode{}).
		Where("uuid = ? AND graph_uuid = ? AND version = ?", nodeID, graphID, expectedVersion).
		Updates(map[string]any{
			"title":              title,
			"objective_markdown": markdown,
			"version":            expectedVersion + 1,
			"updated_at":         now,
		})
	if result.Error != nil {
		return result.Error
	}
	if result.RowsAffected == 0 {
		return fault.New(fault.Conflict, "节点状态已变化，请刷新后重试")
	}
	var oldImages []model.ActionImage
	if err := t.DB.Where("node_uuid = ?", nodeID).Find(&oldImages).Error; err != nil {
		return err
	}
	if err := t.DB.Where("node_uuid = ?", nodeID).Delete(&model.ActionImage{}).Error; err != nil {
		return err
	}
	newAssetIDs := make([]string, 0, len(images))
	kept := make(map[string]bool, len(images))
	for i, image := range images {
		assetID := image.AssetID
		if err := t.DB.Create(&model.ActionImage{
			NodeUUID:  nodeID,
			AssetUUID: &assetID,
			Position:  uint16(i + 1),
			AltText:   image.Alt,
		}).Error; err != nil {
			return err
		}
		newAssetIDs = append(newAssetIDs, assetID)
		kept[assetID] = true
	}
	if len(newAssetIDs) > 0 {
		if err := media.BindAssets(t.DB, t.Actor.UserID, "action", nodeID, newAssetIDs); err != nil {
			return err
		}
	}
	var removedAssetIDs []string
	for _, old := range oldImages {
		if old.AssetUUID != nil && !kept[*old.AssetUUID] {
			removedAssetIDs = append(removedAssetIDs, *old.AssetUUID)
		}
	}
	if len(removedAssetIDs) > 0 {
		return media.MarkAssetsDeleted(t.DB, t.Actor.UserID, removedAssetIDs)
	}
	return nil
}

func (t *actionTransaction) Revise(r app.Revision) error {
	now, uuid := time.Now().UTC(), id.New()
	text := ""
	if r.Document.Markdown != nil {
		text = *r.Document.Markdown
	}
	doc := model.DocumentVersion{UUID: uuid, GraphUUID: r.GraphID, NodeUUID: r.NodeID, Kind: r.Kind, RevisionNumber: r.Number, Mode: r.Document.Mode, ChangeKind: r.ChangeKind, Markdown: text, ActorUUID: r.ActorID, GenerationUUID: pointer(r.GenerationID), PreviousVersionUUID: pointer(r.Previous.ID), CreatedAt: now}
	if err := t.DB.Create(&doc).Error; err != nil {
		return err
	}
	// 首次写入时状态行可能还不存在；必须真正创建，否则后续版本号会从 0 重新计算并撞唯一键。
	state := model.DocumentState{GraphUUID: r.GraphID, NodeUUID: r.NodeID, Kind: r.Kind}
	if err := t.DB.Where("node_uuid = ? AND kind = ?", r.NodeID, r.Kind).Assign(map[string]any{
		"graph_uuid": r.GraphID, "mode": r.Document.Mode, "local_version_uuid": uuid,
		"effective_version_uuid": uuid, "updated_at": now,
	}).FirstOrCreate(&state).Error; err != nil {
		return err
	}
	updates := map[string]any{"version": r.ExpectedVersion + 1, "updated_at": now}
	if r.Kind == "expression" {
		updates["expression_title"] = r.Title
	}
	if err := t.DB.Model(&model.ActionNode{}).Where("uuid = ?", r.NodeID).Updates(updates).Error; err != nil {
		return err
	}
	return nil
}

// ReplaceCitations 替换当前节点表达对他人的正式引用边，保持 primary 行动接续边不变。
func (t *actionTransaction) ReplaceCitations(graphID, nodeID string, sources []app.GenerationSource) error {
	if err := t.DB.Where("graph_uuid = ? AND target_node_uuid = ? AND kind = ?", graphID, nodeID, "citation").Delete(&model.ActionReference{}).Error; err != nil {
		return err
	}
	now := time.Now().UTC()
	for _, source := range sources {
		var opinion *string
		if source.Opinion != "" {
			value := source.Opinion
			opinion = &value
		}
		row := model.ActionReference{
			UUID:                        id.New(),
			GraphUUID:                   graphID,
			SourceNodeUUID:              source.NodeID,
			TargetNodeUUID:              nodeID,
			Kind:                        "citation",
			SourceNodeVersion:           source.Version,
			SourceExpressionVersionUUID: pointer(source.ExpressionID),
			Stance:                      source.Stance,
			Opinion:                     opinion,
			Snapshot:                    source.Snapshot,
			CreatedAt:                   now,
		}
		if err := t.DB.Create(&row).Error; err != nil {
			return err
		}
	}
	return nil
}

// ClearExpressionExtras 清空表达时移除挂在该表达下的轻表态和个人主页精选占位，不动他人引用快照。
func (t *actionTransaction) ClearExpressionExtras(graphID, nodeID string) error {
	if err := t.DB.Where("node_uuid = ? AND type = ?", nodeID, notify.ProblemAnswerAccepted).Delete(&model.Notification{}).Error; err != nil {
		return err
	}
	if err := t.DB.Where("graph_uuid = ? AND node_uuid = ?", graphID, nodeID).Delete(&model.ExpressionStance{}).Error; err != nil {
		return err
	}
	return t.DB.Where("node_uuid = ?", nodeID).Delete(&model.ProfileHighlight{}).Error
}
