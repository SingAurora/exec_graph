package expression

import (
	"context"
	"errors"
	"time"

	app "github.com/singaurora/exec-graph/backend/internal/application/expression"
	"github.com/singaurora/exec-graph/backend/internal/infrastructure/persistence/model"
	"github.com/singaurora/exec-graph/backend/internal/shared/fault"
	"github.com/singaurora/exec-graph/backend/internal/shared/id"
	"github.com/singaurora/exec-graph/backend/internal/shared/timezone"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

// FindExpressionByUUID 读取单篇未删除表达并装配作者、图、依据数与被引用数（兼容 UUID 与短编号 E<id>）。
func (r *Repository) FindExpressionByUUID(ctx context.Context, expressionUUID string) (app.StoredExpression, error) {
	var row model.Expression
	query := r.db.WithContext(ctx).Where("deleted_at IS NULL")
	if num, ok := id.ParseCode('E', expressionUUID); ok {
		query = query.Where("id = ?", num)
	} else {
		query = query.Where("uuid = ?", expressionUUID)
	}
	if err := query.First(&row).Error; err != nil {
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
		ID        uint64    `gorm:"column:id"`
		UUID      string    `gorm:"column:uuid"`
		Title     string    `gorm:"column:title"`
		Markdown  string    `gorm:"column:markdown"`
		CreatedAt time.Time `gorm:"column:created_at"`
	}
	var eRows []evidenceRow
	if err := r.db.WithContext(ctx).
		Table("expression_actions AS ea").
		Select("a.id, a.uuid, a.title, a.markdown, a.created_at").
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
			Code:      id.FormatCode('A', row.ID),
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

// ListByGraph 分页查询指定引文图（或 graphUUID 为空时全部未删除引文图）下的表达列表；支持本人私有标签精确或模糊筛选。
func (r *Repository) ListByGraph(ctx context.Context, viewerUUID, graphUUID, keyword, tag, tagPrefix string, onlyTagged bool, sort string, offset, limit int) ([]app.StoredExpression, int64, error) {
	base := r.db.WithContext(ctx).Table("expressions AS e").
		Joins("INNER JOIN graphs AS g ON g.uuid = e.graph_uuid AND g.deleted_at IS NULL").
		Where("e.deleted_at IS NULL")
	if graphUUID != "" {
		base = base.Where("e.graph_uuid = ?", graphUUID)
	}
	if viewerUUID != "" && tag != "" {
		base = base.Where(`EXISTS (
			SELECT 1 FROM user_expression_tags AS uet
			WHERE uet.user_uuid = ? AND uet.expression_uuid = e.uuid AND uet.tag = ?
		)`, viewerUUID, tag)
	} else if viewerUUID != "" && tagPrefix != "" {
		like := "%" + escapeLike(tagPrefix) + "%"
		base = base.Where(`EXISTS (
			SELECT 1 FROM user_expression_tags AS uet
			WHERE uet.user_uuid = ? AND uet.expression_uuid = e.uuid AND uet.tag LIKE ? ESCAPE '\\'
		)`, viewerUUID, like)
	} else if viewerUUID != "" && onlyTagged {
		base = base.Where(`EXISTS (
			SELECT 1 FROM user_expression_tags AS uet
			WHERE uet.user_uuid = ? AND uet.expression_uuid = e.uuid
		)`, viewerUUID)
	}
	return r.queryExpressionPage(ctx, base, keyword, sort, offset, limit)
}

// ListByAuthor 分页查询某位作者发布的表达列表。
func (r *Repository) ListByAuthor(ctx context.Context, authorUUID, keyword, sort string, offset, limit int) ([]app.StoredExpression, int64, error) {
	base := r.db.WithContext(ctx).Table("expressions AS e").
		Joins("INNER JOIN graphs AS g ON g.uuid = e.graph_uuid AND g.deleted_at IS NULL").
		Where("e.author_uuid = ? AND e.deleted_at IS NULL", authorUUID)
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

// ListFollowingExpressions 分页查询当前用户关注的用户、关注的引文图以及关注的问题下的最新观点（排除本人发布）。
func (r *Repository) ListFollowingExpressions(ctx context.Context, userUUID string, offset, limit int) ([]app.StoredExpression, int64, error) {
	base := r.db.WithContext(ctx).Table("expressions AS e").
		Joins("INNER JOIN graphs AS g ON g.uuid = e.graph_uuid AND g.deleted_at IS NULL").
		Where("e.deleted_at IS NULL AND e.author_uuid <> ?", userUUID).
		Where(`(
			e.author_uuid IN (SELECT followed_user_uuid FROM user_follows WHERE follower_uuid = ?)
			OR e.graph_uuid IN (SELECT graph_uuid FROM graph_follows WHERE user_uuid = ?)
			OR EXISTS (
				SELECT 1 FROM problem_answers AS pa
				INNER JOIN graph_problems AS p ON p.uuid = pa.problem_uuid
				INNER JOIN problem_follows AS pf ON pf.problem_uuid = p.uuid AND pf.user_uuid = ?
				WHERE pa.node_uuid = e.uuid AND pa.review_status = 'accepted'
			)
		)`, userUUID, userUUID, userUUID)
	return r.queryExpressionPage(ctx, base, "", "latest", offset, limit)
}

// ListFollowingCitations 分页查询他人引用当前用户观点，或所关注用户发出的非自引引文记录。
func (r *Repository) ListFollowingCitations(ctx context.Context, userUUID string, offset, limit int) ([]app.CitationView, int64, error) {
	base := r.db.WithContext(ctx).Table("expression_citations AS ec").
		Joins("INNER JOIN graphs AS g ON g.uuid = ec.graph_uuid AND g.deleted_at IS NULL").
		Joins("INNER JOIN expressions AS se ON se.uuid = ec.source_expression_uuid AND se.deleted_at IS NULL").
		Joins("INNER JOIN expressions AS te ON te.uuid = ec.target_expression_uuid AND te.deleted_at IS NULL").
		Where(`(
			(se.author_uuid = ? AND te.author_uuid <> ?)
			OR (
				te.author_uuid IN (SELECT followed_user_uuid FROM user_follows WHERE follower_uuid = ?)
				AND te.author_uuid <> ?
				AND se.author_uuid <> te.author_uuid
			)
		)`, userUUID, userUUID, userUUID, userUUID)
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

// LoadGraphNetwork 读取某张图的引文网络：返回本图全部未删除表达，以及两端均属于本图的有效引用边。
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
	allCites, err := r.hydrateCitations(ctx, citeRows)
	if err != nil {
		return nil, nil, err
	}
	inGraphCites := make([]app.CitationView, 0, len(allCites))
	for _, cite := range allCites {
		if cite.SourceGraphUUID == graphUUID && cite.TargetGraphUUID == graphUUID {
			inGraphCites = append(inGraphCites, cite)
		}
	}
	return exprs, inGraphCites, nil
}

func (r *Repository) queryExpressionPage(ctx context.Context, base *gorm.DB, keyword, sort string, offset, limit int) ([]app.StoredExpression, int64, error) {
	codeID, isCode := id.ParseCode('E', keyword)
	terms := searchTerms(keyword)
	if isCode {
		like := "%" + escapeLike(keyword) + "%"
		base = base.Where("(e.id = ? OR e.title LIKE ? ESCAPE '\\\\' OR e.markdown LIKE ? ESCAPE '\\\\')", codeID, like, like)
	} else {
		for _, term := range terms {
			like := "%" + escapeLike(term) + "%"
			base = base.Where("(e.title LIKE ? ESCAPE '\\\\' OR e.markdown LIKE ? ESCAPE '\\\\')", like, like)
		}
	}
	var total int64
	if err := base.Count(&total).Error; err != nil {
		return nil, 0, err
	}
	if total == 0 {
		return []app.StoredExpression{}, 0, nil
	}
	query := base.Select("e.*")
	if isCode {
		query = query.Order(clause.Expr{SQL: "CASE WHEN e.id = ? THEN 0 ELSE 1 END ASC", Vars: []any{codeID}})
	} else if len(terms) > 0 {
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
