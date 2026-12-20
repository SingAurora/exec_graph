package expression

import (
	"context"
	"strings"
	"time"

	app "github.com/singaurora/exec-graph/backend/internal/application/expression"
	"github.com/singaurora/exec-graph/backend/internal/infrastructure/persistence/model"
	"github.com/singaurora/exec-graph/backend/internal/shared/id"
	"github.com/singaurora/exec-graph/backend/internal/shared/timezone"
)

func (r *Repository) hydrateExpressions(ctx context.Context, rows []model.Expression) ([]app.StoredExpression, error) {
	if len(rows) == 0 {
		return []app.StoredExpression{}, nil
	}
	exprIDs := make([]string, 0, len(rows))
	graphSet, authorSet := map[string]struct{}{}, map[string]struct{}{}
	for _, row := range rows {
		exprIDs = append(exprIDs, row.UUID)
		graphSet[row.GraphUUID] = struct{}{}
		authorSet[row.AuthorUUID] = struct{}{}
	}
	graphTitles, err := r.loadGraphTitles(ctx, mapKeys(graphSet))
	if err != nil {
		return nil, err
	}
	userMap, err := r.loadAuthors(ctx, mapKeys(authorSet))
	if err != nil {
		return nil, err
	}
	type countRow struct {
		UUID  string `gorm:"column:uuid"`
		Total int    `gorm:"column:total"`
	}
	var evCounts []countRow
	if err := r.db.WithContext(ctx).
		Table("expression_actions AS ea").
		Select("ea.expression_uuid AS uuid, COUNT(*) AS total").
		Joins("INNER JOIN actions AS a ON a.uuid = ea.action_uuid AND a.deleted_at IS NULL").
		Where("ea.expression_uuid IN ?", exprIDs).
		Group("ea.expression_uuid").
		Scan(&evCounts).Error; err != nil {
		return nil, err
	}
	evMap := make(map[string]int, len(evCounts))
	for _, c := range evCounts {
		evMap[c.UUID] = c.Total
	}
	var citeCounts []countRow
	if err := r.db.WithContext(ctx).
		Table("expression_citations AS ec").
		Select("ec.source_expression_uuid AS uuid, COUNT(*) AS total").
		Joins("INNER JOIN expressions AS te ON te.uuid = ec.target_expression_uuid AND te.deleted_at IS NULL").
		Where("ec.source_expression_uuid IN ?", exprIDs).
		Group("ec.source_expression_uuid").
		Scan(&citeCounts).Error; err != nil {
		return nil, err
	}
	citeMap := make(map[string]int, len(citeCounts))
	for _, c := range citeCounts {
		citeMap[c.UUID] = c.Total
	}
	type probRow struct {
		NodeUUID                string `gorm:"column:node_uuid"`
		ProblemUUID             string `gorm:"column:problem_uuid"`
		ProblemTitle            string `gorm:"column:problem_title"`
		ProblemRuleText         string `gorm:"column:problem_rule_text"`
		ReviewSummary           string `gorm:"column:review_summary"`
		ReviewReasoningMarkdown string `gorm:"column:review_reasoning_markdown"`
		ReviewModel             string `gorm:"column:review_model"`
	}
	var probRows []probRow
	if err := r.db.WithContext(ctx).
		Table("problem_answers AS pa").
		Select("pa.node_uuid, p.uuid AS problem_uuid, p.title AS problem_title, p.rule_text AS problem_rule_text, pa.review_summary, pa.review_reasoning_markdown, pa.review_model").
		Joins("INNER JOIN graph_problems AS p ON p.uuid = pa.problem_uuid").
		Where("pa.node_uuid IN ? AND pa.review_status = 'accepted'", exprIDs).
		Order("pa.id DESC").
		Scan(&probRows).Error; err != nil {
		return nil, err
	}
	probMap := make(map[string]*app.ProblemTagSummary, len(probRows))
	for _, p := range probRows {
		if _, exists := probMap[p.NodeUUID]; !exists {
			probMap[p.NodeUUID] = &app.ProblemTagSummary{
				UUID:                    p.ProblemUUID,
				Title:                   p.ProblemTitle,
				RuleText:                p.ProblemRuleText,
				ReviewSummary:           p.ReviewSummary,
				ReviewReasoningMarkdown: p.ReviewReasoningMarkdown,
				ReviewModel:             p.ReviewModel,
			}
		}
	}
	if len(probMap) > 0 {
		type genFeedbackRow struct {
			ExpressionUUID      string `gorm:"column:expression_uuid"`
			ProblemUUID         string `gorm:"column:problem_uuid"`
			ProblemRuleFeedback string `gorm:"column:problem_rule_feedback"`
		}
		var fbRows []genFeedbackRow
		if err := r.db.WithContext(ctx).
			Table("expression_generations").
			Select("expression_uuid, problem_uuid, problem_rule_feedback").
			Where("expression_uuid IN ? AND confirmed_at IS NOT NULL AND problem_uuid IS NOT NULL AND problem_rule_feedback <> ''", exprIDs).
			Order("confirmed_at DESC, id DESC").
			Scan(&fbRows).Error; err == nil {
			applied := map[string]struct{}{}
			for _, fb := range fbRows {
				if _, done := applied[fb.ExpressionUUID]; done {
					continue
				}
				if tag, ok := probMap[fb.ExpressionUUID]; ok && tag.UUID == fb.ProblemUUID && strings.TrimSpace(fb.ProblemRuleFeedback) != "" {
					tag.ReviewSummary = strings.TrimSpace(fb.ProblemRuleFeedback)
					applied[fb.ExpressionUUID] = struct{}{}
				}
			}
		}
	}
	out := make([]app.StoredExpression, 0, len(rows))
	for _, row := range rows {
		conv := ""
		if row.ConversationUUID != nil {
			conv = *row.ConversationUUID
		}
		out = append(out, app.StoredExpression{
			UUID:             row.UUID,
			Code:             id.FormatCode('E', row.ID),
			GraphUUID:        row.GraphUUID,
			GraphTitle:       graphTitles[row.GraphUUID],
			AuthorUUID:       row.AuthorUUID,
			Author:           userMap[row.AuthorUUID],
			Title:            row.Title,
			Markdown:         row.Markdown,
			Model:            row.Model,
			ConversationUUID: conv,
			EvidenceCount:    evMap[row.UUID],
			CitationCount:    citeMap[row.UUID],
			Problem:          probMap[row.UUID],
			Version:          row.Version,
			CreatedAt:        row.CreatedAt,
			UpdatedAt:        row.UpdatedAt,
		})
	}
	return out, nil
}

func (r *Repository) hydrateCitations(ctx context.Context, rows []model.ExpressionCitation) ([]app.CitationView, error) {
	if len(rows) == 0 {
		return []app.CitationView{}, nil
	}
	exprSet := map[string]struct{}{}
	for _, row := range rows {
		exprSet[row.SourceExpressionUUID] = struct{}{}
		exprSet[row.TargetExpressionUUID] = struct{}{}
	}
	var exprRows []model.Expression
	if err := r.db.WithContext(ctx).Where("uuid IN ? AND deleted_at IS NULL", mapKeys(exprSet)).Find(&exprRows).Error; err != nil {
		return nil, err
	}
	exprMap := make(map[string]model.Expression, len(exprRows))
	authorSet := map[string]struct{}{}
	graphSet := map[string]struct{}{}
	for _, e := range exprRows {
		exprMap[e.UUID] = e
		authorSet[e.AuthorUUID] = struct{}{}
		graphSet[e.GraphUUID] = struct{}{}
	}
	authors, err := r.loadAuthors(ctx, mapKeys(authorSet))
	if err != nil {
		return nil, err
	}
	graphTitles, err := r.loadGraphTitles(ctx, mapKeys(graphSet))
	if err != nil {
		return nil, err
	}
	out := make([]app.CitationView, 0, len(rows))
	for _, row := range rows {
		src, okSrc := exprMap[row.SourceExpressionUUID]
		tgt, okTgt := exprMap[row.TargetExpressionUUID]
		if !okSrc || !okTgt {
			continue
		}
		out = append(out, app.CitationView{
			UUID:                  row.UUID,
			GraphUUID:             row.GraphUUID,
			GraphTitle:            graphTitles[row.GraphUUID],
			SourceGraphUUID:       src.GraphUUID,
			SourceGraphTitle:      graphTitles[src.GraphUUID],
			SourceExpressionUUID:  row.SourceExpressionUUID,
			SourceCode:            id.FormatCode('E', src.ID),
			SourceTitle:           src.Title,
			SourceMarkdownExcerpt: excerpt(src.Markdown, 140),
			SourceAuthor:          authors[src.AuthorUUID],
			TargetGraphUUID:       tgt.GraphUUID,
			TargetGraphTitle:      graphTitles[tgt.GraphUUID],
			TargetExpressionUUID:  row.TargetExpressionUUID,
			TargetCode:            id.FormatCode('E', tgt.ID),
			TargetTitle:           tgt.Title,
			TargetAuthor:          authors[tgt.AuthorUUID],
			Stance:                row.Stance,
			Opinion:               row.Opinion,
			CreatedAt:             timezone.InChina(row.CreatedAt).Format(time.RFC3339),
		})
	}
	return out, nil
}

func (r *Repository) loadGraphTitles(ctx context.Context, uuids []string) (map[string]string, error) {
	if len(uuids) == 0 {
		return map[string]string{}, nil
	}
	var graphs []model.Graph
	if err := r.db.WithContext(ctx).Where("uuid IN ?", uuids).Find(&graphs).Error; err != nil {
		return nil, err
	}
	out := make(map[string]string, len(graphs))
	for _, g := range graphs {
		out[g.UUID] = g.Title
	}
	return out, nil
}

func (r *Repository) loadAuthors(ctx context.Context, uuids []string) (map[string]*app.AuthorSummary, error) {
	if len(uuids) == 0 {
		return map[string]*app.AuthorSummary{}, nil
	}
	var users []model.User
	if err := r.db.WithContext(ctx).Where("uuid IN ?", uuids).Find(&users).Error; err != nil {
		return nil, err
	}
	out := make(map[string]*app.AuthorSummary, len(users))
	for _, u := range users {
		avatar := ""
		if u.AvatarAssetUUID != nil && *u.AvatarAssetUUID != "" {
			avatar = mediaURL(*u.AvatarAssetUUID)
		}
		out[u.UUID] = &app.AuthorSummary{UUID: u.UUID, Name: u.Name, Avatar: avatar}
	}
	return out, nil
}

func (r *Repository) loadMessages(ctx context.Context, conversationUUID string, confirmedOnly bool) ([]app.StoredMessage, error) {
	q := r.db.WithContext(ctx).Where("conversation_uuid = ?", conversationUUID)
	if confirmedOnly {
		q = q.Where("confirmed_at IS NOT NULL")
	}
	var rows []model.ExpressionMessage
	if err := q.Order("sequence_number ASC").Find(&rows).Error; err != nil {
		return nil, err
	}
	out := make([]app.StoredMessage, 0, len(rows))
	for _, row := range rows {
		out = append(out, app.StoredMessage{
			UUID:           row.UUID,
			SequenceNumber: row.SequenceNumber,
			Speaker:        row.Speaker,
			AuthorUUID:     row.AuthorUUID,
			Body:           row.Body,
			ConfirmedAt:    row.ConfirmedAt,
			CreatedAt:      row.CreatedAt,
		})
	}
	return out, nil
}

func mapKeys(m map[string]struct{}) []string {
	out := make([]string, 0, len(m))
	for k := range m {
		out = append(out, k)
	}
	return out
}

func excerpt(s string, maxRunes int) string {
	cleaned := strings.Join(strings.Fields(s), " ")
	runes := []rune(cleaned)
	if len(runes) <= maxRunes {
		return cleaned
	}
	return string(runes[:maxRunes]) + "…"
}
