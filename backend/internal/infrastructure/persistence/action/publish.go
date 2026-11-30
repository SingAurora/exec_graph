package action

import (
	"time"

	app "github.com/singaurora/exec-graph/backend/internal/application/action"
	"github.com/singaurora/exec-graph/backend/internal/infrastructure/persistence/media"
	"github.com/singaurora/exec-graph/backend/internal/infrastructure/persistence/model"
	"github.com/singaurora/exec-graph/backend/internal/shared/id"
)

// rootFlag 只把图中第一个节点标记为根；没有引用但编号更大的独立 Paper 不是根。
func rootFlag(number uint32) uint8 {
	if number == 1 {
		return 1
	}
	return 0
}

func (t *actionTransaction) Publish(p app.Publication) error {
	root := rootFlag(p.Number)
	node := model.ActionNode{UUID: p.ID, GraphUUID: p.GraphID, NodeNumber: p.Number, IsRoot: root, AuthorUUID: p.ActorID, Title: p.Generation.Title, ObjectiveMarkdown: p.Generation.Objective, ContextGuideSnapshot: p.Guide, HistoryNodeCount: p.HistoryCount, NodeLevel: p.Level, Version: 1, CreatedAt: p.CreatedAt, UpdatedAt: p.CreatedAt}
	if err := t.DB.Create(&node).Error; err != nil {
		return err
	}
	if err := t.DB.Model(&model.Graph{}).Where("uuid = ?", p.GraphID).Update("next_node_number", p.Number+1).Error; err != nil {
		return err
	}
	for _, source := range p.Sources {
		var opinion *string
		if source.Opinion != "" {
			value := source.Opinion
			opinion = &value
		}
		row := model.ActionReference{UUID: id.New(), GraphUUID: p.GraphID, SourceNodeUUID: source.NodeID, TargetNodeUUID: p.ID, Kind: source.Kind, SourceNodeVersion: source.Version, SourceExpressionVersionUUID: pointer(source.ExpressionID), Stance: source.Stance, Opinion: opinion, Snapshot: source.Snapshot, CreatedAt: p.CreatedAt}
		if err := t.DB.Create(&row).Error; err != nil {
			return err
		}
	}
	assetIDs := make([]string, 0, len(p.Images))
	for i, image := range p.Images {
		if err := t.DB.Create(&model.ActionImage{NodeUUID: p.ID, AssetUUID: &image.AssetID, Position: uint16(i + 1), AltText: image.Alt}).Error; err != nil {
			return err
		}
		assetIDs = append(assetIDs, image.AssetID)
	}
	return media.BindAssets(t.DB, p.ActorID, "action", p.ID, assetIDs)
}

// InitializeNodeDocuments 继承主要来源的已发布表达；没有可继承版本时创建待生成文档。
func (t *actionTransaction) InitializeNodeDocuments(graphID, nodeID, expressionVersionID string) error {
	now := time.Now().UTC()
	if expressionVersionID == "" {
		return t.DB.Create(&model.NodeDocument{UUID: id.New(), GraphUUID: graphID, NodeUUID: nodeID, Kind: "expression", Status: "pending", CreatedAt: now, UpdatedAt: now}).Error
	}
	state := model.DocumentState{GraphUUID: graphID, NodeUUID: nodeID, Kind: "expression", Mode: "inherit", EffectiveVersionUUID: &expressionVersionID, UpdatedAt: now}
	if err := t.DB.Create(&state).Error; err != nil {
		return err
	}
	return t.DB.Create(&model.NodeDocument{UUID: id.New(), GraphUUID: graphID, NodeUUID: nodeID, Kind: "expression", Status: "published", PublishedVersion: &expressionVersionID, CreatedAt: now, UpdatedAt: now}).Error
}
