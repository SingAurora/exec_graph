package expression

import (
	"context"
	"encoding/json"
	"errors"
	"strings"
	"time"

	app "github.com/singaurora/exec-graph/backend/internal/application/expression"
	appmedia "github.com/singaurora/exec-graph/backend/internal/application/media"
	mediapersist "github.com/singaurora/exec-graph/backend/internal/infrastructure/persistence/media"
	"github.com/singaurora/exec-graph/backend/internal/infrastructure/persistence/model"
	notificationpersist "github.com/singaurora/exec-graph/backend/internal/infrastructure/persistence/notification"
	"github.com/singaurora/exec-graph/backend/internal/shared/fault"
	"github.com/singaurora/exec-graph/backend/internal/shared/id"
	"github.com/singaurora/exec-graph/backend/internal/shared/timezone"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

// RecordGeneration 在事务内追加本轮用户与 AI 消息并落库生成记录。
func (r *Repository) RecordGeneration(ctx context.Context, p app.RecordGenerationParams) (app.StoredGeneration, []app.StoredMessage, error) {
	now := timezone.InChina(time.Now())
	actionJSON, _ := json.Marshal(p.ActionUUIDs)
	citeJSON, _ := json.Marshal(p.Citations)
	var genRow model.ExpressionGeneration
	err := r.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		var conv model.ExpressionConversation
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).Where("uuid = ?", p.ConversationUUID).First(&conv).Error; err != nil {
			return err
		}
		nextSeq := conv.NextMessageSequence
		var inputThroughSeq uint32
		var outID *string
		author := p.AuthorUUID
		if strings.TrimSpace(p.UserMessage) != "" {
			userMsg := model.ExpressionMessage{
				UUID:             id.New(),
				ConversationUUID: conv.UUID,
				SequenceNumber:   nextSeq,
				Speaker:          "user",
				AuthorUUID:       &author,
				Body:             p.UserMessage,
				CreatedAt:        now,
			}
			if err := tx.Create(&userMsg).Error; err != nil {
				return err
			}
			inputThroughSeq = nextSeq
			nextSeq++
		}
		if strings.TrimSpace(p.AIReply) != "" {
			aiMsg := model.ExpressionMessage{
				UUID:             id.New(),
				ConversationUUID: conv.UUID,
				SequenceNumber:   nextSeq,
				Speaker:          "ai",
				Body:             p.AIReply,
				CreatedAt:        now,
			}
			if err := tx.Create(&aiMsg).Error; err != nil {
				return err
			}
			idCopy := aiMsg.UUID
			outID = &idCopy
			nextSeq++
		}
		if err := tx.Model(&model.ExpressionConversation{}).
			Where("id = ?", conv.ID).
			Updates(map[string]any{
				"next_message_sequence": nextSeq,
				"version":               conv.Version + 1,
				"updated_at":            now,
			}).Error; err != nil {
			return err
		}
		inTok, outTok := p.InputTokens, p.OutputTokens
		genRow = model.ExpressionGeneration{
			UUID:                 id.New(),
			ConversationUUID:     conv.UUID,
			GraphUUID:            p.GraphUUID,
			ExpressionUUID:       p.ExpressionUUID,
			RequestedByUUID:      p.AuthorUUID,
			RequestKey:           p.RequestKey,
			Status:               "succeeded",
			InputThroughSequence: inputThroughSeq,
			OutputMessageUUID:    outID,
			PromptSnapshot:       p.PromptSnapshot,
			ActionUUIDsJSON:      string(actionJSON),
			CitationsJSON:        string(citeJSON),
			ProblemUUID:          p.ProblemUUID,
			ProblemRuleSatisfied: p.ProblemRuleSatisfied,
			ProblemRuleFeedback:  trimStringRunes(strings.TrimSpace(p.ProblemRuleFeedback), 512),
			GraphPromptFeedback:  trimStringRunes(strings.TrimSpace(p.GraphPromptFeedback), 512),
			Model:                p.Model,
			GeneratedTitle:       p.GeneratedTitle,
			GeneratedMarkdown:    p.GeneratedMarkdown,
			InputTokens:          &inTok,
			OutputTokens:         &outTok,
			CreatedAt:            now,
			CompletedAt:          &now,
		}
		return tx.Create(&genRow).Error
	})
	if err != nil {
		return app.StoredGeneration{}, nil, err
	}
	msgs, err := r.loadMessages(ctx, p.ConversationUUID, false)
	if err != nil {
		return app.StoredGeneration{}, nil, err
	}
	return toStoredGeneration(genRow), msgs, nil
}

// ConfirmCreate 在事务内发布新表达、写入依据行动与他人引用，并确认对话消息。
func (r *Repository) ConfirmCreate(ctx context.Context, gen app.StoredGeneration, authorUUID string) (app.StoredExpression, error) {
	now := timezone.InChina(time.Now())
	exprUUID := id.New()
	err := r.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		convID := gen.ConversationUUID
		expr := model.Expression{
			UUID:             exprUUID,
			GraphUUID:        gen.GraphUUID,
			AuthorUUID:       authorUUID,
			Title:            gen.GeneratedTitle,
			Markdown:         gen.GeneratedMarkdown,
			Model:            gen.Model,
			ConversationUUID: &convID,
			Version:          1,
			CreatedAt:        now,
			UpdatedAt:        now,
		}
		if err := tx.Create(&expr).Error; err != nil {
			return err
		}
		if err := syncExpressionAssets(tx, authorUUID, exprUUID, gen.GeneratedMarkdown); err != nil {
			return err
		}
		if err := replaceEvidenceActions(tx, exprUUID, gen.ActionUUIDs, now); err != nil {
			return err
		}
		insertedCites, err := replaceCitations(tx, gen.GraphUUID, exprUUID, gen.Citations, now)
		if err != nil {
			return err
		}
		if err := syncProblemAnswer(tx, gen, exprUUID, authorUUID, now); err != nil {
			return err
		}
		if err := notificationpersist.WriteExpressionPublished(tx, expr); err != nil {
			return err
		}
		if err := notificationpersist.WriteExpressionCitations(tx, expr, insertedCites); err != nil {
			return err
		}
		throughSeq := uint32(0)
		if gen.InputThroughSequence > 0 {
			throughSeq = gen.InputThroughSequence + 1
		}
		return markConfirmed(tx, gen.UUID, gen.ConversationUUID, exprUUID, throughSeq, now)
	})
	if err != nil {
		return app.StoredExpression{}, err
	}
	return r.FindExpressionByUUID(ctx, exprUUID)
}

// ConfirmUpdate 在事务内校验版本并更新已有表达的最终文本及前提关联。
func (r *Repository) ConfirmUpdate(ctx context.Context, expressionUUID, authorUUID string, expectedVersion uint32, gen app.StoredGeneration) (app.StoredExpression, error) {
	now := timezone.InChina(time.Now())
	err := r.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		var row model.Expression
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).
			Where("uuid = ? AND deleted_at IS NULL", expressionUUID).
			First(&row).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return fault.New(fault.NotFound, "观点不存在")
			}
			return err
		}
		if row.AuthorUUID != authorUUID {
			return fault.New(fault.Forbidden, "只能修改自己的观点")
		}
		if row.Version != expectedVersion {
			return fault.New(fault.Conflict, "观点已更新，请刷新后重试")
		}
		convID := gen.ConversationUUID
		if err := tx.Model(&model.Expression{}).Where("id = ?", row.ID).Updates(map[string]any{
			"title":             gen.GeneratedTitle,
			"markdown":          gen.GeneratedMarkdown,
			"model":             gen.Model,
			"conversation_uuid": convID,
			"version":           row.Version + 1,
			"updated_at":        now,
		}).Error; err != nil {
			return err
		}
		if err := syncExpressionAssets(tx, authorUUID, expressionUUID, gen.GeneratedMarkdown); err != nil {
			return err
		}
		if err := replaceEvidenceActions(tx, expressionUUID, gen.ActionUUIDs, now); err != nil {
			return err
		}
		insertedCites, err := replaceCitations(tx, row.GraphUUID, expressionUUID, gen.Citations, now)
		if err != nil {
			return err
		}
		if err := syncProblemAnswer(tx, gen, expressionUUID, authorUUID, now); err != nil {
			return err
		}
		row.Title = gen.GeneratedTitle
		row.Markdown = gen.GeneratedMarkdown
		if err := notificationpersist.WriteExpressionCitations(tx, row, insertedCites); err != nil {
			return err
		}
		throughSeq := uint32(0)
		if gen.InputThroughSequence > 0 {
			throughSeq = gen.InputThroughSequence + 1
		}
		return markConfirmed(tx, gen.UUID, gen.ConversationUUID, expressionUUID, throughSeq, now)
	})
	if err != nil {
		return app.StoredExpression{}, err
	}
	return r.FindExpressionByUUID(ctx, expressionUUID)
}

// SoftDelete 逻辑删除作者本人的表达，并清理发出的引用边。
func (r *Repository) SoftDelete(ctx context.Context, expressionUUID, authorUUID string) error {
	now := timezone.InChina(time.Now())
	return r.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		var row model.Expression
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).
			Where("uuid = ? AND deleted_at IS NULL", expressionUUID).
			First(&row).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return fault.New(fault.NotFound, "观点不存在")
			}
			return err
		}
		if row.AuthorUUID != authorUUID {
			return fault.New(fault.Forbidden, "只能删除自己的观点")
		}
		if err := tx.Model(&model.Expression{}).Where("id = ?", row.ID).Update("deleted_at", now).Error; err != nil {
			return err
		}
		if err := tx.Where("target_expression_uuid = ?", expressionUUID).Delete(&model.ExpressionCitation{}).Error; err != nil {
			return err
		}
		if err := markExpressionAssetsDeleted(tx, authorUUID, expressionUUID); err != nil {
			return err
		}
		return tx.Where("user_uuid = ? AND node_uuid = ?", authorUUID, expressionUUID).Delete(&model.ProfileHighlight{}).Error
	})
}

// syncExpressionAssets 在观点创建/更新事务内绑定归属本观点的图片，并回收编辑后不再引用的旧观点图。
func syncExpressionAssets(tx *gorm.DB, authorUUID, exprUUID, markdown string) error {
	referenced := appmedia.ExtractMarkdownAssetUUIDs(markdown)
	refSet := make(map[string]struct{}, len(referenced))
	for _, assetID := range referenced {
		refSet[assetID] = struct{}{}
	}
	if len(referenced) > 0 {
		var bindable []string
		if err := tx.Model(&model.MediaAsset{}).
			Where("owner_uuid = ? AND uuid IN ? AND status = 'ready' AND deleted_at IS NULL", authorUUID, referenced).
			Where("attached_uuid IS NULL OR attached_type = 'draft' OR (attached_type = 'expression' AND attached_uuid = ?)", exprUUID).
			Pluck("uuid", &bindable).Error; err != nil {
			return err
		}
		if len(bindable) > 0 {
			if err := mediapersist.BindAssets(tx, authorUUID, "expression", exprUUID, bindable); err != nil {
				return err
			}
		}
	}
	var currentAssets []string
	if err := tx.Model(&model.MediaAsset{}).
		Where("owner_uuid = ? AND attached_type = 'expression' AND attached_uuid = ? AND status <> 'deleted'", authorUUID, exprUUID).
		Pluck("uuid", &currentAssets).Error; err != nil {
		return err
	}
	var removed []string
	for _, assetID := range currentAssets {
		if _, kept := refSet[assetID]; !kept {
			removed = append(removed, assetID)
		}
	}
	if len(removed) > 0 {
		return mediapersist.MarkAssetsDeleted(tx, authorUUID, removed)
	}
	return nil
}

// markExpressionAssetsDeleted 在软删观点时标记其专属配图为待回收。
func markExpressionAssetsDeleted(tx *gorm.DB, authorUUID, exprUUID string) error {
	var ids []string
	if err := tx.Model(&model.MediaAsset{}).
		Where("owner_uuid = ? AND attached_type = 'expression' AND attached_uuid = ? AND status <> 'deleted'", authorUUID, exprUUID).
		Pluck("uuid", &ids).Error; err != nil {
		return err
	}
	if len(ids) == 0 {
		return nil
	}
	return mediapersist.MarkAssetsDeleted(tx, authorUUID, ids)
}

func replaceEvidenceActions(tx *gorm.DB, exprUUID string, actionIDs []string, now time.Time) error {
	if err := tx.Where("expression_uuid = ?", exprUUID).Delete(&model.ExpressionAction{}).Error; err != nil {
		return err
	}
	if len(actionIDs) == 0 {
		return nil
	}
	rows := make([]model.ExpressionAction, 0, len(actionIDs))
	for i, aid := range actionIDs {
		rows = append(rows, model.ExpressionAction{
			ExpressionUUID: exprUUID,
			ActionUUID:     aid,
			SortOrder:      uint16(i + 1),
			CreatedAt:      now,
		})
	}
	return tx.Create(&rows).Error
}

func replaceCitations(tx *gorm.DB, graphUUID, targetExprUUID string, cites []app.CitationInput, now time.Time) ([]model.ExpressionCitation, error) {
	if err := tx.Where("target_expression_uuid = ?", targetExprUUID).Delete(&model.ExpressionCitation{}).Error; err != nil {
		return nil, err
	}
	if len(cites) == 0 {
		return nil, nil
	}
	rows := make([]model.ExpressionCitation, 0, len(cites))
	for _, c := range cites {
		rows = append(rows, model.ExpressionCitation{
			UUID:                 id.New(),
			GraphUUID:            graphUUID,
			SourceExpressionUUID: c.SourceExpressionUUID,
			TargetExpressionUUID: targetExprUUID,
			Stance:               c.Stance,
			Opinion:              c.Opinion,
			CreatedAt:            now,
		})
	}
	if err := tx.Create(&rows).Error; err != nil {
		return nil, err
	}
	return rows, nil
}

func syncProblemAnswer(tx *gorm.DB, gen app.StoredGeneration, exprUUID, authorUUID string, now time.Time) error {
	if gen.ProblemUUID == nil || strings.TrimSpace(*gen.ProblemUUID) == "" {
		return nil
	}
	problemUUID := strings.TrimSpace(*gen.ProblemUUID)
	var prob model.GraphProblem
	if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).
		Where("uuid = ? AND graph_uuid = ?", problemUUID, gen.GraphUUID).
		First(&prob).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return fault.New(fault.NotFound, "所选问题不存在或不属于当前引文图")
		}
		return err
	}
	summary := strings.TrimSpace(gen.ProblemRuleFeedback)
	if summary == "" {
		summary = "已通过问题规则核验。"
	}
	summary = trimStringRunes(summary, 500)
	reviewModel := trimStringRunes(strings.TrimSpace(gen.Model), 64)

	var existingAns model.ProblemAnswer
	err := tx.Where("problem_uuid = ? AND node_uuid = ? AND review_status = 'accepted'", problemUUID, exprUUID).
		Order("id DESC").
		First(&existingAns).Error
	if err == nil {
		return tx.Model(&model.ProblemAnswer{}).Where("id = ?", existingAns.ID).Updates(map[string]any{
			"expression_snapshot":       gen.GeneratedMarkdown,
			"review_summary":            summary,
			"review_reasoning_markdown": summary,
			"review_model":              reviewModel,
		}).Error
	}
	if !errors.Is(err, gorm.ErrRecordNotFound) {
		return err
	}

	ansUUID := id.New()
	ans := model.ProblemAnswer{
		UUID:                    ansUUID,
		ProblemUUID:             problemUUID,
		GraphUUID:               gen.GraphUUID,
		NodeUUID:                exprUUID,
		AuthorUUID:              authorUUID,
		ExpressionSnapshot:      gen.GeneratedMarkdown,
		ReviewStatus:            "accepted",
		ReviewSummary:           summary,
		ReviewReasoningMarkdown: summary,
		ReviewModel:             reviewModel,
		CreatedAt:               now,
	}
	if err := tx.Create(&ans).Error; err != nil {
		return err
	}
	updates := map[string]any{
		"answer_count":     prob.AnswerCount + 1,
		"last_activity_at": now,
		"updated_at":       now,
	}
	if err := tx.Model(&model.GraphProblem{}).Where("id = ?", prob.ID).Updates(updates).Error; err != nil {
		return err
	}
	return notificationpersist.WriteProblemAnswer(tx, prob, ans)
}

func trimStringRunes(s string, max int) string {
	runes := []rune(s)
	if len(runes) <= max {
		return s
	}
	return string(runes[:max])
}

func markConfirmed(tx *gorm.DB, genUUID, convUUID, exprUUID string, throughSeq uint32, now time.Time) error {
	if err := tx.Model(&model.ExpressionGeneration{}).
		Where("uuid = ?", genUUID).
		Updates(map[string]any{"expression_uuid": exprUUID, "confirmed_at": now}).Error; err != nil {
		return err
	}
	if err := tx.Model(&model.ExpressionConversation{}).
		Where("uuid = ?", convUUID).
		Updates(map[string]any{"expression_uuid": exprUUID, "updated_at": now}).Error; err != nil {
		return err
	}
	if throughSeq == 0 {
		return nil
	}
	return tx.Model(&model.ExpressionMessage{}).
		Where("conversation_uuid = ? AND sequence_number <= ? AND confirmed_at IS NULL", convUUID, throughSeq).
		Update("confirmed_at", now).Error
}
