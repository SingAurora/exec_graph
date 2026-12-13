// Package expression 实现论文式表达、三前提关联与 AI 推理对话的 GORM 持久化仓储。
package expression

import (
	"context"
	"encoding/json"
	"errors"
	"net/url"
	"strings"
	"time"

	app "github.com/singaurora/exec-graph/backend/internal/application/expression"
	"github.com/singaurora/exec-graph/backend/internal/infrastructure/persistence/model"
	"github.com/singaurora/exec-graph/backend/internal/shared/fault"
	"github.com/singaurora/exec-graph/backend/internal/shared/id"
	"github.com/singaurora/exec-graph/backend/internal/shared/timezone"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

// Repository 持有 GORM 数据库句柄。
type Repository struct {
	db *gorm.DB
}

// New 创建表达持久化仓储。
func New(db *gorm.DB) *Repository {
	return &Repository{db: db}
}

// FindGraphMeta 读取未删除图的基础信息与表达规范提示词。
func (r *Repository) FindGraphMeta(ctx context.Context, graphUUID string) (app.GraphMeta, error) {
	var row model.Graph
	if err := r.db.WithContext(ctx).Where("uuid = ? AND deleted_at IS NULL", graphUUID).First(&row).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return app.GraphMeta{}, fault.New(fault.NotFound, "引文图不存在")
		}
		return app.GraphMeta{}, err
	}
	return app.GraphMeta{UUID: row.UUID, Title: row.Title, ExpressionPrompt: row.ExpressionPrompt}, nil
}

// FindProblemByUUID 读取指定图下的问题标题与 Markdown 规则作为推理与合规核验前提。
func (r *Repository) FindProblemByUUID(ctx context.Context, graphUUID, problemUUID string) (app.ProblemPremise, error) {
	var row model.GraphProblem
	if err := r.db.WithContext(ctx).Where("uuid = ? AND graph_uuid = ?", problemUUID, graphUUID).First(&row).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return app.ProblemPremise{}, fault.New(fault.NotFound, "所选问题不存在或不属于当前引文图")
		}
		return app.ProblemPremise{}, err
	}
	return app.ProblemPremise{
		UUID:      row.UUID,
		GraphUUID: row.GraphUUID,
		Kind:      row.Kind,
		Title:     row.Title,
		RuleText:  row.RuleText,
	}, nil
}

// FindActionsByUUIDs 批量读取本人未删除的个人行动作为前提，保持入参顺序。
func (r *Repository) FindActionsByUUIDs(ctx context.Context, authorUUID string, uuids []string) ([]app.ActionPremise, error) {
	if len(uuids) == 0 {
		return nil, nil
	}
	var rows []model.PersonalAction
	if err := r.db.WithContext(ctx).
		Where("author_uuid = ? AND uuid IN ? AND deleted_at IS NULL", authorUUID, uuids).
		Find(&rows).Error; err != nil {
		return nil, err
	}
	byID := make(map[string]model.PersonalAction, len(rows))
	for _, row := range rows {
		byID[row.UUID] = row
	}
	out := make([]app.ActionPremise, 0, len(rows))
	for _, u := range uuids {
		row, ok := byID[u]
		if !ok {
			continue
		}
		out = append(out, app.ActionPremise{
			UUID:       row.UUID,
			AuthorUUID: row.AuthorUUID,
			Title:      row.Title,
			Markdown:   row.Markdown,
			CreatedAt:  row.CreatedAt,
		})
	}
	return out, nil
}

// FindExpressionsByUUIDs 批量读取同图内未删除的表达作为引用前提。
func (r *Repository) FindExpressionsByUUIDs(ctx context.Context, graphUUID string, uuids []string) ([]app.CitationPremise, error) {
	if len(uuids) == 0 {
		return nil, nil
	}
	var rows []model.Expression
	if err := r.db.WithContext(ctx).
		Where("graph_uuid = ? AND uuid IN ? AND deleted_at IS NULL", graphUUID, uuids).
		Find(&rows).Error; err != nil {
		return nil, err
	}
	authorSet := map[string]struct{}{}
	for _, row := range rows {
		authorSet[row.AuthorUUID] = struct{}{}
	}
	authorIDs := make([]string, 0, len(authorSet))
	for a := range authorSet {
		authorIDs = append(authorIDs, a)
	}
	var users []model.User
	if len(authorIDs) > 0 {
		if err := r.db.WithContext(ctx).Where("uuid IN ?", authorIDs).Find(&users).Error; err != nil {
			return nil, err
		}
	}
	nameMap := make(map[string]string, len(users))
	for _, u := range users {
		nameMap[u.UUID] = u.Name
	}
	out := make([]app.CitationPremise, 0, len(rows))
	for _, row := range rows {
		out = append(out, app.CitationPremise{
			UUID:       row.UUID,
			GraphUUID:  row.GraphUUID,
			AuthorUUID: row.AuthorUUID,
			AuthorName: nameMap[row.AuthorUUID],
			Title:      row.Title,
			Markdown:   row.Markdown,
		})
	}
	return out, nil
}

// HasCitationPath 检查同图引文图中是否存在从 fromExprUUID 到 toExprUUID 的反向可达路径，防止形成循环引用。
func (r *Repository) HasCitationPath(ctx context.Context, graphUUID, fromExprUUID, toExprUUID string) (bool, error) {
	if fromExprUUID == toExprUUID {
		return true, nil
	}
	var edges []model.ExpressionCitation
	if err := r.db.WithContext(ctx).Where("graph_uuid = ?", graphUUID).Find(&edges).Error; err != nil {
		return false, err
	}
	// 边方向：source 被 target 引用；若要新增 to -> from 引用，需检查 from 是否已被 to 直接或间接引用（即沿 source -> target 从 from 出发能否到达 to）。
	adj := make(map[string][]string, len(edges))
	for _, e := range edges {
		adj[e.SourceExpressionUUID] = append(adj[e.SourceExpressionUUID], e.TargetExpressionUUID)
	}
	visited := map[string]bool{fromExprUUID: true}
	queue := []string{fromExprUUID}
	for len(queue) > 0 {
		curr := queue[0]
		queue = queue[1:]
		for _, next := range adj[curr] {
			if next == toExprUUID {
				return true, nil
			}
			if !visited[next] {
				visited[next] = true
				queue = append(queue, next)
			}
		}
	}
	return false, nil
}

// LoadConversationMessages 校验归属后只读加载对话历史消息，供草稿恢复使用（不存在返回 NotFound）。
func (r *Repository) LoadConversationMessages(ctx context.Context, graphUUID, ownerUUID, conversationUUID string) ([]app.StoredMessage, error) {
	var conv model.ExpressionConversation
	if err := r.db.WithContext(ctx).Where("uuid = ?", conversationUUID).First(&conv).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, fault.New(fault.NotFound, "推理对话不存在")
		}
		return nil, err
	}
	if conv.OwnerUUID != ownerUUID || conv.GraphUUID != graphUUID {
		return nil, fault.New(fault.Forbidden, "无权访问该推理对话")
	}
	return r.loadMessages(ctx, conv.UUID, false)
}

// EnsureConversation 获取或新建作者在本图下的推理对话，并返回历史消息。
func (r *Repository) EnsureConversation(ctx context.Context, graphUUID, ownerUUID, conversationUUID string, expressionUUID *string) (string, []app.StoredMessage, error) {
	if conversationUUID != "" {
		var conv model.ExpressionConversation
		if err := r.db.WithContext(ctx).Where("uuid = ?", conversationUUID).First(&conv).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return "", nil, fault.New(fault.NotFound, "推理对话不存在")
			}
			return "", nil, err
		}
		if conv.OwnerUUID != ownerUUID || conv.GraphUUID != graphUUID {
			return "", nil, fault.New(fault.Forbidden, "无权使用该推理对话")
		}
		msgs, err := r.loadMessages(ctx, conv.UUID, false)
		return conv.UUID, msgs, err
	}
	now := timezone.InChina(time.Now())
	conv := model.ExpressionConversation{
		UUID:                id.New(),
		GraphUUID:           graphUUID,
		OwnerUUID:           ownerUUID,
		ExpressionUUID:      expressionUUID,
		NextMessageSequence: 1,
		Version:             1,
		CreatedAt:           now,
		UpdatedAt:           now,
	}
	if err := r.db.WithContext(ctx).Create(&conv).Error; err != nil {
		return "", nil, err
	}
	return conv.UUID, []app.StoredMessage{}, nil
}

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
		userSeq := conv.NextMessageSequence
		aiSeq := userSeq + 1
		author := p.AuthorUUID
		userMsg := model.ExpressionMessage{
			UUID:             id.New(),
			ConversationUUID: conv.UUID,
			SequenceNumber:   userSeq,
			Speaker:          "user",
			AuthorUUID:       &author,
			Body:             p.UserMessage,
			CreatedAt:        now,
		}
		aiMsg := model.ExpressionMessage{
			UUID:             id.New(),
			ConversationUUID: conv.UUID,
			SequenceNumber:   aiSeq,
			Speaker:          "ai",
			Body:             p.AIReply,
			CreatedAt:        now,
		}
		if err := tx.Create(&userMsg).Error; err != nil {
			return err
		}
		if err := tx.Create(&aiMsg).Error; err != nil {
			return err
		}
		if err := tx.Model(&model.ExpressionConversation{}).
			Where("id = ?", conv.ID).
			Updates(map[string]any{
				"next_message_sequence": aiSeq + 1,
				"version":               conv.Version + 1,
				"updated_at":            now,
			}).Error; err != nil {
			return err
		}
		outID := aiMsg.UUID
		inTok, outTok := p.InputTokens, p.OutputTokens
		genRow = model.ExpressionGeneration{
			UUID:                 id.New(),
			ConversationUUID:     conv.UUID,
			GraphUUID:            p.GraphUUID,
			ExpressionUUID:       p.ExpressionUUID,
			RequestedByUUID:      p.AuthorUUID,
			RequestKey:           p.RequestKey,
			Status:               "succeeded",
			InputThroughSequence: userSeq,
			OutputMessageUUID:    &outID,
			PromptSnapshot:       p.PromptSnapshot,
			ActionUUIDsJSON:      string(actionJSON),
			CitationsJSON:        string(citeJSON),
			ProblemUUID:          p.ProblemUUID,
			ProblemRuleSatisfied: p.ProblemRuleSatisfied,
			ProblemRuleFeedback:  p.ProblemRuleFeedback,
			GraphPromptFeedback:  p.GraphPromptFeedback,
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

// FindGeneration 读取单条 AI 生成记录。
func (r *Repository) FindGeneration(ctx context.Context, generationUUID string) (app.StoredGeneration, error) {
	var row model.ExpressionGeneration
	if err := r.db.WithContext(ctx).Where("uuid = ?", generationUUID).First(&row).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return app.StoredGeneration{}, fault.New(fault.NotFound, "生成记录不存在")
		}
		return app.StoredGeneration{}, err
	}
	return toStoredGeneration(row), nil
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
		if err := replaceEvidenceActions(tx, exprUUID, gen.ActionUUIDs, now); err != nil {
			return err
		}
		if err := replaceCitations(tx, gen.GraphUUID, exprUUID, gen.Citations, now); err != nil {
			return err
		}
		if err := syncProblemAnswer(tx, gen, exprUUID, authorUUID, now); err != nil {
			return err
		}
		if err := markConfirmed(tx, gen.UUID, gen.ConversationUUID, exprUUID, gen.InputThroughSequence+1, now); err != nil {
			return err
		}
		return nil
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
		if err := replaceEvidenceActions(tx, expressionUUID, gen.ActionUUIDs, now); err != nil {
			return err
		}
		if err := replaceCitations(tx, row.GraphUUID, expressionUUID, gen.Citations, now); err != nil {
			return err
		}
		if err := syncProblemAnswer(tx, gen, expressionUUID, authorUUID, now); err != nil {
			return err
		}
		return markConfirmed(tx, gen.UUID, gen.ConversationUUID, expressionUUID, gen.InputThroughSequence+1, now)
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
		return tx.Where("user_uuid = ? AND node_uuid = ?", authorUUID, expressionUUID).Delete(&model.ProfileHighlight{}).Error
	})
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

func replaceCitations(tx *gorm.DB, graphUUID, targetExprUUID string, cites []app.CitationInput, now time.Time) error {
	if err := tx.Where("target_expression_uuid = ?", targetExprUUID).Delete(&model.ExpressionCitation{}).Error; err != nil {
		return err
	}
	if len(cites) == 0 {
		return nil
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
	return tx.Create(&rows).Error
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
	promoteBest := prob.Kind == "discuss" || prob.BestAnswerUUID == nil || *prob.BestAnswerUUID == ""
	var bestGen uint32
	if promoteBest {
		bestGen = prob.BestGeneration + 1
	}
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
		ComparedBestAnswerUUID:  prob.BestAnswerUUID,
		BestGeneration:          bestGen,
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
	if promoteBest {
		updates["best_answer_uuid"] = ansUUID
		updates["best_node_uuid"] = exprUUID
		updates["best_generation"] = bestGen
	}
	return tx.Model(&model.GraphProblem{}).Where("id = ?", prob.ID).Updates(updates).Error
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
	return tx.Model(&model.ExpressionMessage{}).
		Where("conversation_uuid = ? AND sequence_number <= ? AND confirmed_at IS NULL", convUUID, throughSeq).
		Update("confirmed_at", now).Error
}

func toStoredGeneration(row model.ExpressionGeneration) app.StoredGeneration {
	var actionIDs []string
	_ = json.Unmarshal([]byte(row.ActionUUIDsJSON), &actionIDs)
	var cites []app.CitationInput
	_ = json.Unmarshal([]byte(row.CitationsJSON), &cites)
	return app.StoredGeneration{
		UUID:                 row.UUID,
		ConversationUUID:     row.ConversationUUID,
		GraphUUID:            row.GraphUUID,
		ExpressionUUID:       row.ExpressionUUID,
		RequestedByUUID:      row.RequestedByUUID,
		RequestKey:           row.RequestKey,
		Status:               row.Status,
		InputThroughSequence: row.InputThroughSequence,
		ActionUUIDs:          actionIDs,
		Citations:            cites,
		ProblemUUID:          row.ProblemUUID,
		ProblemRuleSatisfied: row.ProblemRuleSatisfied,
		ProblemRuleFeedback:  row.ProblemRuleFeedback,
		GraphPromptFeedback:  row.GraphPromptFeedback,
		Model:                row.Model,
		GeneratedTitle:       row.GeneratedTitle,
		GeneratedMarkdown:    row.GeneratedMarkdown,
		ConfirmedAt:          row.ConfirmedAt,
	}
}

func mediaURL(assetUUID string) string {
	return "/api/commands/media/file?assetUuid=" + url.QueryEscape(assetUUID)
}

func searchTerms(raw string) []string {
	fields := strings.Fields(strings.ToLower(strings.TrimSpace(raw)))
	if len(fields) == 0 {
		return nil
	}
	seen := make(map[string]struct{}, len(fields))
	out := make([]string, 0, len(fields))
	for _, f := range fields {
		if _, ok := seen[f]; ok {
			continue
		}
		seen[f] = struct{}{}
		out = append(out, f)
		if len(out) >= 8 {
			break
		}
	}
	return out
}

func escapeLike(value string) string {
	return strings.NewReplacer(`\`, `\\`, `%`, `\%`, `_`, `\_`).Replace(value)
}
