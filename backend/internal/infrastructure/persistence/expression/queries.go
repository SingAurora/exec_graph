package expression

import (
	"context"
	"errors"
	"strings"
	"time"

	app "github.com/singaurora/exec-graph/backend/internal/application/expression"
	"github.com/singaurora/exec-graph/backend/internal/infrastructure/persistence/model"
	"github.com/singaurora/exec-graph/backend/internal/shared/fault"
	"github.com/singaurora/exec-graph/backend/internal/shared/timezone"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

// FindExpressionByUUID 读取单篇未删除表达并装配作者、图、依据数与被引用数。
func (r *Repository) FindExpressionByUUID(ctx context.Context, expressionUUID string) (app.StoredExpression, error) {
	var row model.Expression
	if err := r.db.WithContext(ctx).Where("uuid = ? AND deleted_at IS NULL", expressionUUID).First(&row).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return app.StoredExpression{}, fault.New(fault.NotFound, "观点不存在")
		}
		return app.StoredExpression{}, err
	}
	list, err := r.hydrateExpressions(ctx, []model.Expression{row})
	if err != nil || len(list) == 0 {
		return app.StoredExpression{}, err
	}
	return list[0], nil
}

// LoadDetailExtras 加载表达详情次级区域：仍存在的依据行动、发出引用、被谁引用、已确认 AI 推理对话。
func (r *Repository) LoadDetailExtras(ctx context.Context, expr app.StoredExpression) ([]app.EvidenceActionView, []app.CitationView, []app.CitationView, []app.StoredMessage, error) {
	type evidenceRow struct {
		UUID      string    `gorm:"column:uuid"`
		Title     string    `gorm:"column:title"`
		Markdown  string    `gorm:"column:markdown"`
		CreatedAt time.Time `gorm:"column:created_at"`
	}
	var eRows []evidenceRow
	if err := r.db.WithContext(ctx).
		Table("expression_actions AS ea").
		Select("a.uuid, a.title, a.markdown, a.created_at").
		Joins("INNER JOIN actions AS a ON a.uuid = ea.action_uuid AND a.deleted_at IS NULL").
		Where("ea.expression_uuid = ?", expr.UUID).
		Order("ea.sort_order ASC, ea.id ASC").
		Scan(&eRows).Error; err != nil {
		return nil, nil, nil, nil, err
	}
	evidence := make([]app.EvidenceActionView, 0, len(eRows))
	for _, row := range eRows {
		evidence = append(evidence, app.EvidenceActionView{
			UUID:      row.UUID,
			Title:     row.Title,
			Markdown:  row.Markdown,
			CreatedAt: timezone.InChina(row.CreatedAt).Format(time.RFC3339),
		})
	}
	var outRows []model.ExpressionCitation
	if err := r.db.WithContext(ctx).Where("target_expression_uuid = ?", expr.UUID).Order("created_at ASC, id ASC").Find(&outRows).Error; err != nil {
		return nil, nil, nil, nil, err
	}
	var inRows []model.ExpressionCitation
	if err := r.db.WithContext(ctx).Where("source_expression_uuid = ?", expr.UUID).Order("created_at DESC, id DESC").Find(&inRows).Error; err != nil {
		return nil, nil, nil, nil, err
	}
	citations, err := r.hydrateCitations(ctx, outRows)
	if err != nil {
		return nil, nil, nil, nil, err
	}
	citedBy, err := r.hydrateCitations(ctx, inRows)
	if err != nil {
		return nil, nil, nil, nil, err
	}
	var msgs []app.StoredMessage
	if expr.ConversationUUID != "" {
		msgs, err = r.loadMessages(ctx, expr.ConversationUUID, true)
		if err != nil {
			return nil, nil, nil, nil, err
		}
	}
	return evidence, citations, citedBy, msgs, nil
}

// ListByGraph 分页查询某张图下的表达列表。
func (r *Repository) ListByGraph(ctx context.Context, graphUUID, keyword, sort string, offset, limit int) ([]app.StoredExpression, int64, error) {
	base := r.db.WithContext(ctx).Table("expressions AS e").
		Joins("INNER JOIN graphs AS g ON g.uuid = e.graph_uuid AND g.deleted_at IS NULL").
		Where("e.graph_uuid = ? AND e.deleted_at IS NULL", graphUUID)
	return r.queryExpressionPage(ctx, base, keyword, sort, offset, limit)
}

// ListByAuthor 分页查询某位作者发布的表达列表。
func (r *Repository) ListByAuthor(ctx context.Context, authorUUID, keyword, sort string, offset, limit int) ([]app.StoredExpression, int64, error) {
	base := r.db.WithContext(ctx).Table("expressions AS e").
		Joins("INNER JOIN graphs AS g ON g.uuid = e.graph_uuid AND g.deleted_at IS NULL").
		Where("e.author_uuid = ? AND e.deleted_at IS NULL", authorUUID)
	return r.queryExpressionPage(ctx, base, keyword, sort, offset, limit)
}

// ListFeed 分页查询发现页跨图表达流。
func (r *Repository) ListFeed(ctx context.Context, keyword, sort string, offset, limit int) ([]app.StoredExpression, int64, error) {
	base := r.db.WithContext(ctx).Table("expressions AS e").
		Joins("INNER JOIN graphs AS g ON g.uuid = e.graph_uuid AND g.deleted_at IS NULL").
		Where("e.deleted_at IS NULL")
	return r.queryExpressionPage(ctx, base, keyword, sort, offset, limit)
}

// ListHighlights 按位置顺序读取指定用户主页置顶的精选表达。
func (r *Repository) ListHighlights(ctx context.Context, userUUID string) ([]app.StoredExpression, error) {
	var rows []model.Expression
	err := r.db.WithContext(ctx).
		Table("profile_highlights AS h").
		Select("e.*").
		Joins("INNER JOIN expressions AS e ON e.uuid = h.node_uuid AND e.deleted_at IS NULL").
		Joins("INNER JOIN graphs AS g ON g.uuid = e.graph_uuid AND g.deleted_at IS NULL").
		Where("h.user_uuid = ? AND e.author_uuid = ?", userUUID, userUUID).
		Order("h.position ASC").
		Find(&rows).Error
	if err != nil {
		return nil, err
	}
	return r.hydrateExpressions(ctx, rows)
}

// ListFollowingExpressions 分页查询当前用户已关注问题下通过评审的表达。
func (r *Repository) ListFollowingExpressions(ctx context.Context, userUUID string, offset, limit int) ([]app.StoredExpression, int64, error) {
	base := r.db.WithContext(ctx).Table("expressions AS e").
		Joins("INNER JOIN graphs AS g ON g.uuid = e.graph_uuid AND g.deleted_at IS NULL").
		Where("e.deleted_at IS NULL").
		Where(`EXISTS (
			SELECT 1 FROM problem_answers AS pa
			INNER JOIN graph_problems AS p ON p.uuid = pa.problem_uuid
			INNER JOIN problem_follows AS pf ON pf.problem_uuid = p.uuid AND pf.user_uuid = ?
			WHERE pa.node_uuid = e.uuid AND pa.review_status = 'accepted'
		)`, userUUID)
	return r.queryExpressionPage(ctx, base, "", "latest", offset, limit)
}

// ListFollowingCitations 分页查询他人引用当前用户表达或所关注用户发出的引文记录。
func (r *Repository) ListFollowingCitations(ctx context.Context, userUUID string, offset, limit int) ([]app.CitationView, int64, error) {
	base := r.db.WithContext(ctx).Table("expression_citations AS ec").
		Joins("INNER JOIN graphs AS g ON g.uuid = ec.graph_uuid AND g.deleted_at IS NULL").
		Joins("INNER JOIN expressions AS se ON se.uuid = ec.source_expression_uuid AND se.deleted_at IS NULL").
		Joins("INNER JOIN expressions AS te ON te.uuid = ec.target_expression_uuid AND te.deleted_at IS NULL").
		Where(`(
			(se.author_uuid = ? AND te.author_uuid <> ?)
			OR te.author_uuid IN (SELECT followed_user_uuid FROM user_follows WHERE follower_uuid = ?)
		)`, userUUID, userUUID, userUUID)
	var total int64
	if err := base.Count(&total).Error; err != nil {
		return nil, 0, err
	}
	if total == 0 {
		return []app.CitationView{}, 0, nil
	}
	var rows []model.ExpressionCitation
	if err := base.Select("ec.*").Order("ec.created_at DESC, ec.id DESC").Offset(offset).Limit(limit).Find(&rows).Error; err != nil {
		return nil, 0, err
	}
	items, err := r.hydrateCitations(ctx, rows)
	return items, total, err
}

// LoadGraphNetwork 读取某张图的完整引文网络（全部未删除表达及有效他人引用边）。
func (r *Repository) LoadGraphNetwork(ctx context.Context, graphUUID string) ([]app.StoredExpression, []app.CitationView, error) {
	var rows []model.Expression
	if err := r.db.WithContext(ctx).
		Where("graph_uuid = ? AND deleted_at IS NULL", graphUUID).
		Order("created_at ASC, id ASC").
		Find(&rows).Error; err != nil {
		return nil, nil, err
	}
	exprs, err := r.hydrateExpressions(ctx, rows)
	if err != nil {
		return nil, nil, err
	}
	var citeRows []model.ExpressionCitation
	if err := r.db.WithContext(ctx).
		Where("graph_uuid = ?", graphUUID).
		Order("created_at ASC, id ASC").
		Find(&citeRows).Error; err != nil {
		return nil, nil, err
	}
	cites, err := r.hydrateCitations(ctx, citeRows)
	return exprs, cites, err
}

func (r *Repository) queryExpressionPage(ctx context.Context, base *gorm.DB, keyword, sort string, offset, limit int) ([]app.StoredExpression, int64, error) {
	terms := searchTerms(keyword)
	for _, term := range terms {
		like := "%" + escapeLike(term) + "%"
		base = base.Where("(e.title LIKE ? ESCAPE '\\\\' OR e.markdown LIKE ? ESCAPE '\\\\')", like, like)
	}
	var total int64
	if err := base.Count(&total).Error; err != nil {
		return nil, 0, err
	}
	if total == 0 {
		return []app.StoredExpression{}, 0, nil
	}
	query := base.Select("e.*")
	if len(terms) > 0 {
		firstLike := "%" + escapeLike(terms[0]) + "%"
		query = query.Order(clause.Expr{SQL: "CASE WHEN e.title LIKE ? ESCAPE '\\\\' THEN 0 ELSE 1 END ASC", Vars: []any{firstLike}})
	}
	switch sort {
	case "citations":
		query = query.Order("(SELECT COUNT(*) FROM expression_citations AS ec INNER JOIN expressions AS te ON te.uuid = ec.target_expression_uuid AND te.deleted_at IS NULL WHERE ec.source_expression_uuid = e.uuid) DESC, e.created_at DESC, e.id DESC")
	default:
		query = query.Order("e.created_at DESC, e.id DESC")
	}
	var rows []model.Expression
	if err := query.Offset(offset).Limit(limit).Find(&rows).Error; err != nil {
		return nil, 0, err
	}
	items, err := r.hydrateExpressions(ctx, rows)
	return items, total, err
}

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
	graphIDs := mapKeys(graphSet)
	authorIDs := mapKeys(authorSet)
	var graphs []model.Graph
	if err := r.db.WithContext(ctx).Where("uuid IN ?", graphIDs).Find(&graphs).Error; err != nil {
		return nil, err
	}
	graphTitles := make(map[string]string, len(graphs))
	for _, g := range graphs {
		graphTitles[g.UUID] = g.Title
	}
	userMap, err := r.loadAuthors(ctx, authorIDs)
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
		ProblemKind             string `gorm:"column:problem_kind"`
		ProblemTitle            string `gorm:"column:problem_title"`
		ProblemRuleText         string `gorm:"column:problem_rule_text"`
		ReviewSummary           string `gorm:"column:review_summary"`
		ReviewReasoningMarkdown string `gorm:"column:review_reasoning_markdown"`
		ReviewModel             string `gorm:"column:review_model"`
	}
	var probRows []probRow
	if err := r.db.WithContext(ctx).
		Table("problem_answers AS pa").
		Select("pa.node_uuid, p.uuid AS problem_uuid, p.kind AS problem_kind, p.title AS problem_title, p.rule_text AS problem_rule_text, pa.review_summary, pa.review_reasoning_markdown, pa.review_model").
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
				Kind:                    p.ProblemKind,
				Title:                   p.ProblemTitle,
				RuleText:                p.ProblemRuleText,
				ReviewSummary:           p.ReviewSummary,
				ReviewReasoningMarkdown: p.ReviewReasoningMarkdown,
				ReviewModel:             p.ReviewModel,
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
			SourceExpressionUUID:  row.SourceExpressionUUID,
			SourceTitle:           src.Title,
			SourceMarkdownExcerpt: excerpt(src.Markdown, 140),
			SourceAuthor:          authors[src.AuthorUUID],
			TargetExpressionUUID:  row.TargetExpressionUUID,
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
