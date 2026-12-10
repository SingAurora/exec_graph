package catalogue

import (
	"context"

	app "github.com/singaurora/exec-graph/backend/internal/application/catalogue"
	"github.com/singaurora/exec-graph/backend/internal/infrastructure/persistence/model"
	"gorm.io/gorm"
)

const feedUserMaxTopExpressions = 2

type feedUserStatsRow struct {
	UserUUID        string `gorm:"column:user_uuid"`
	CitationCount   int64  `gorm:"column:citation_count"`
	ExpressionCount int64  `gorm:"column:expression_count"`
	ActionCount     int64  `gorm:"column:action_count"`
}

type feedUserTopExprRow struct {
	UUID               string `gorm:"column:uuid"`
	GraphUUID          string `gorm:"column:graph_uuid"`
	GraphTitle         string `gorm:"column:graph_title"`
	AuthorUUID         string `gorm:"column:author_uuid"`
	ExpressionTitle    string `gorm:"column:expression_title"`
	ExpressionMarkdown string `gorm:"column:expression_markdown"`
	CitationCount      int64  `gorm:"column:citation_count"`
}

// FeedUsersPage 在数据库层筛选、排序并分页返回发现页用户列表，默认按被引用次数降序展示。
func (r *Repository) FeedUsersPage(ctx context.Context, keyword, sort string, offset, limit int) ([]app.FeedUserView, int, error) {
	db := r.db.WithContext(ctx)
	base := db.Table("users AS u").Where("u.disabled_at IS NULL")
	terms := splitSearchTerms(keyword)
	for _, term := range terms {
		like := "%" + escapeLike(term) + "%"
		base = base.Where("(u.name LIKE ? OR u.biography_markdown LIKE ?)", like, like)
	}
	var total int64
	if err := base.Count(&total).Error; err != nil {
		return nil, 0, err
	}
	if total == 0 {
		return []app.FeedUserView{}, 0, nil
	}

	// 按作者预聚合三个派生子表，避免多个一对多表直接 JOIN 造成计数放大并满足 ONLY_FULL_GROUP_BY。
	citationSub := `SELECT
		se.author_uuid AS user_uuid,
		COUNT(DISTINCT ec.uuid) AS citation_count,
		COUNT(DISTINCT CASE WHEN ec.stance = 'adopt' THEN ec.uuid END) AS adopt_count,
		COUNT(DISTINCT CASE WHEN ec.stance = 'doubt' THEN ec.uuid END) AS doubt_count,
		COUNT(DISTINCT CASE WHEN ec.stance = 'reject' THEN ec.uuid END) AS reject_count
	FROM expression_citations ec
	JOIN graphs rg ON rg.uuid = ec.graph_uuid AND rg.deleted_at IS NULL
	JOIN expressions se ON se.uuid = ec.source_expression_uuid AND se.deleted_at IS NULL
	JOIN expressions te ON te.uuid = ec.target_expression_uuid AND te.deleted_at IS NULL
	GROUP BY se.author_uuid`

	expressionSub := `SELECT
		e.author_uuid AS user_uuid,
		COUNT(DISTINCT e.uuid) AS expression_count
	FROM expressions e
	JOIN graphs g ON g.uuid = e.graph_uuid AND g.deleted_at IS NULL
	WHERE e.deleted_at IS NULL
	GROUP BY e.author_uuid`

	activitySub := `SELECT
		a.author_uuid AS user_uuid,
		COUNT(DISTINCT a.uuid) AS action_count,
		MAX(a.created_at) AS recent_action_at
	FROM actions a
	WHERE a.deleted_at IS NULL
	GROUP BY a.author_uuid`

	query := base.
		Joins("LEFT JOIN (" + citationSub + ") c ON c.user_uuid = u.uuid").
		Joins("LEFT JOIN (" + expressionSub + ") e ON e.user_uuid = u.uuid").
		Joins("LEFT JOIN (" + activitySub + ") a ON a.user_uuid = u.uuid").
		Select(`u.uuid AS user_uuid,
			COALESCE(c.citation_count, 0) AS citation_count,
			COALESCE(e.expression_count, 0) AS expression_count,
			COALESCE(a.action_count, 0) AS action_count`)

	if len(terms) > 0 {
		firstLike := "%" + escapeLike(terms[0]) + "%"
		query = query.Order(gorm.Expr("CASE WHEN u.name LIKE ? THEN 0 ELSE 1 END ASC", firstLike))
	}
	switch sort {
	case "recent":
		query = query.Order("COALESCE(a.recent_action_at, u.created_at) DESC, COALESCE(c.citation_count, 0) DESC, COALESCE(e.expression_count, 0) DESC, u.uuid DESC")
	case "latest":
		query = query.Order("u.created_at DESC, u.uuid DESC")
	default:
		query = query.Order("COALESCE(c.citation_count, 0) DESC, COALESCE(c.adopt_count, 0) DESC, COALESCE(e.expression_count, 0) DESC, COALESCE(a.recent_action_at, u.created_at) DESC, u.uuid DESC")
	}

	var statsRows []feedUserStatsRow
	if err := query.Offset(offset).Limit(limit).Scan(&statsRows).Error; err != nil {
		return nil, 0, err
	}
	if len(statsRows) == 0 {
		return []app.FeedUserView{}, int(total), nil
	}

	userIDs := make([]string, 0, len(statsRows))
	for _, row := range statsRows {
		userIDs = append(userIDs, row.UserUUID)
	}

	var userModels []model.User
	if err := db.Where("uuid IN ?", userIDs).Find(&userModels).Error; err != nil {
		return nil, 0, err
	}
	profileList, err := r.profiles(ctx, userModels)
	if err != nil {
		return nil, 0, err
	}
	profileByID := make(map[string]app.ProfileView, len(profileList))
	for _, profile := range profileList {
		profileByID[profile.ID] = profile
	}

	var topRows []feedUserTopExprRow
	err = db.Table("expressions AS e").
		Joins("JOIN graphs g ON g.uuid = e.graph_uuid AND g.deleted_at IS NULL").
		Joins("JOIN expression_citations ec ON ec.source_expression_uuid = e.uuid").
		Joins("JOIN expressions te ON te.uuid = ec.target_expression_uuid AND te.deleted_at IS NULL").
		Where("e.author_uuid IN ? AND e.deleted_at IS NULL", userIDs).
		Select("e.uuid, e.graph_uuid, g.title AS graph_title, e.author_uuid, e.title AS expression_title, e.markdown AS expression_markdown, COUNT(DISTINCT ec.uuid) AS citation_count").
		Group("e.uuid, e.graph_uuid, g.title, e.author_uuid, e.title, e.markdown").
		Order("citation_count DESC, MAX(e.created_at) DESC, e.uuid DESC").
		Scan(&topRows).Error
	if err != nil {
		return nil, 0, err
	}

	topByAuthor := make(map[string][]app.FeedUserTopExpressionView, len(userIDs))
	for _, row := range topRows {
		if len(topByAuthor[row.AuthorUUID]) >= feedUserMaxTopExpressions {
			continue
		}
		topByAuthor[row.AuthorUUID] = append(topByAuthor[row.AuthorUUID], app.FeedUserTopExpressionView{
			ID:                 row.UUID,
			GraphID:            row.GraphUUID,
			GraphTitle:         row.GraphTitle,
			Title:              row.ExpressionTitle,
			ExpressionMarkdown: row.ExpressionMarkdown,
			CitationCount:      row.CitationCount,
		})
	}

	items := make([]app.FeedUserView, 0, len(statsRows))
	for _, row := range statsRows {
		profile, ok := profileByID[row.UserUUID]
		if !ok {
			continue
		}
		top := topByAuthor[row.UserUUID]
		if top == nil {
			top = []app.FeedUserTopExpressionView{}
		}
		items = append(items, app.FeedUserView{
			ProfileView:     profile,
			CitationCount:   row.CitationCount,
			ExpressionCount: row.ExpressionCount,
			ActionCount:     row.ActionCount,
			TopExpressions:  top,
		})
	}
	return items, int(total), nil
}
