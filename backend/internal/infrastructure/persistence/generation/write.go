package generation

import (
	"encoding/json"
	"time"

	app "github.com/singaurora/exec-graph/backend/internal/application/generation"
	"github.com/singaurora/exec-graph/backend/internal/infrastructure/persistence/model"
	"github.com/singaurora/exec-graph/backend/internal/shared/constants"
	"github.com/singaurora/exec-graph/backend/internal/shared/fault"
	"github.com/singaurora/exec-graph/backend/internal/shared/id"
)

func pointer(value string) *string {
	if value == "" {
		return nil
	}
	return &value
}

func (t *generationTransaction) Reserve(p app.Pending) error {
	ids := append([]string{}, p.Conversation.MessageIDs...)
	for i, body := range p.InputMessages {
		user := model.AIMessage{UUID: id.New(), ConversationUUID: p.Conversation.ID, SequenceNumber: p.Conversation.NextSequence + uint32(i), Speaker: "user", AuthorUUID: &p.ActorID, Body: body, CreatedAt: p.CreatedAt}
		if err := t.DB.Create(&user).Error; err != nil {
			return err
		}
		ids = append(ids, user.UUID)
	}
	var base *uint32
	if p.Mode == "expression" {
		base = &p.ExpectedVersion
	}
	row := model.AIGeneration{UUID: p.ID, ConversationUUID: p.Conversation.ID, GraphUUID: p.GraphID, RequestedByUUID: p.ActorID, RequestKey: p.RequestKey, Mode: p.Mode, Status: "pending", InputThroughSequence: p.InputThroughSequence, BaseNodeVersion: base, InheritedExpressionVersionUUID: pointer(p.InheritedExpressionID), ContextGuideSnapshot: p.Guide, ContextSHA256: p.ContextDigest, Model: p.Model, PromptVersion: app.PromptVersion, CreatedAt: p.CreatedAt}
	if err := t.DB.Create(&row).Error; err != nil {
		return err
	}
	for _, source := range p.Sources {
		if err := t.DB.Create(&model.GenerationSource{GraphUUID: p.GraphID, GenerationUUID: p.ID, SourceNodeUUID: source.NodeID, SourceNodeVersion: source.Version, Kind: source.Kind, SourceExpressionVersionUUID: pointer(source.ExpressionID), Stance: source.Stance, Opinion: pointer(source.Opinion), Snapshot: source.Snapshot}).Error; err != nil {
			return err
		}
	}
	for i, uuid := range ids {
		if err := t.DB.Create(&model.GenerationMessage{ConversationUUID: p.Conversation.ID, GenerationUUID: p.ID, MessageUUID: uuid, Position: uint32(i + 1)}).Error; err != nil {
			return err
		}
	}
	if len(p.InputMessages) > 0 {
		if err := t.DB.Model(&model.AIConversation{}).Where("uuid = ?", p.Conversation.ID).Updates(model.AIConversation{NextMessageSequence: p.InputThroughSequence + 2, UpdatedAt: p.CreatedAt}).Error; err != nil {
			return err
		}
	}
	return t.DB.Create(&model.IdempotencyRecord{UserUUID: p.ActorID, Command: "ai/generate", RequestKey: p.RequestKey, RequestSHA256: p.Digest, Status: "processing", CreatedAt: p.CreatedAt, ExpiresAt: p.CreatedAt.Add(constants.IdempotencyRetention)}).Error
}

func (t *generationTransaction) Complete(uuid string, draft app.Draft, inputTokens, outputTokens uint32) error {
	row, err := t.lock(uuid)
	if err != nil {
		return err
	}
	if row.Status != "pending" {
		return fault.New(fault.Conflict, "生成已结束或超时，请重新发送")
	}
	now, text := time.Now().UTC(), ""
	if draft.Expression.Markdown != nil {
		text = *draft.Expression.Markdown
	}
	output := model.AIMessage{UUID: id.New(), ConversationUUID: row.ConversationUUID, SequenceNumber: row.InputThroughSequence + 1, Speaker: "ai", Body: draft.Reply, CreatedAt: now}
	if err := t.DB.Create(&output).Error; err != nil {
		return err
	}
	update := model.AIGeneration{Status: "succeeded", OutputMessageUUID: &output.UUID, ExpressionMode: &draft.Expression.Mode, ExpressionMarkdown: &text, CompletedAt: &now, InputTokens: &inputTokens, OutputTokens: &outputTokens}
	columns := []string{"Status", "OutputMessageUUID", "ExpressionMode", "ExpressionMarkdown", "CompletedAt", "InputTokens", "OutputTokens"}
	if draft.Expression.Title != "" {
		update.ExpressionTitle = &draft.Expression.Title
		columns = append(columns, "ExpressionTitle")
	}
	if row.Mode == "action" {
		update.GeneratedTitle, update.ObjectiveMarkdown = &draft.Title, &draft.Objective
		columns = append(columns, "GeneratedTitle", "ObjectiveMarkdown")
	}
	if err := t.DB.Model(&model.AIGeneration{}).Where("uuid = ?", uuid).Select(columns).Updates(update).Error; err != nil {
		return err
	}
	view, err := t.Get(uuid)
	if err != nil {
		return err
	}
	encoded, err := json.Marshal(view)
	if err != nil {
		return err
	}
	status := uint16(200)
	return t.DB.Model(&model.IdempotencyRecord{}).Where("user_uuid = ? AND command = ? AND request_key = ?", t.Actor.UserID, "ai/generate", row.RequestKey).Select("Status", "ResponseHTTPStatus", "ResponseJSON").Updates(model.IdempotencyRecord{Status: "succeeded", ResponseHTTPStatus: &status, ResponseJSON: encoded}).Error
}

func (t *generationTransaction) Fail(uuid, code string) error {
	row, err := t.lock(uuid)
	if err != nil {
		return err
	}
	if row.Status != "pending" {
		return nil
	}
	return t.failRow(uuid, code)
}

func (t *generationTransaction) failRow(uuid, code string) error {
	now := time.Now().UTC()
	return t.DB.Model(&model.AIGeneration{}).Where("uuid = ? AND status = ?", uuid, "pending").Select("Status", "ErrorCode", "CompletedAt").Updates(model.AIGeneration{Status: "failed", ErrorCode: &code, CompletedAt: &now}).Error
}
