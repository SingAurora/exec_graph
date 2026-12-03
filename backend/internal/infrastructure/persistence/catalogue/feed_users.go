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
	AdoptCount      int64  `gorm:"column:adopt_count"`
	DoubtCount      int64  `gorm:"column:doubt_count"`
	RejectCount     int64  `gorm:"column:reject_count"`
	ExpressionCount int64  `gorm:"column:expression_count"`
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
		sn.author_uuid AS user_uuid,
		COUNT(DISTINCT r.uuid) AS citation_count,
		COUNT(DISTINCT CASE WHEN r.stance = 'adopt' THEN r.uuid END) AS adopt_count,
		COUNT(DISTINCT CASE WHEN r.stance = 'doubt' THEN r.uuid END) AS doubt_count,
		COUNT(DISTINCT CASE WHEN r.stance = 'reject' THEN r.uuid END) AS reject_count
	FROM action_references r
	JOIN graphs rg ON rg.uuid = r.graph_uuid AND rg.deleted_at IS NULL
	JOIN action_nodes sn ON sn.uuid = r.source_node_uuid
	JOIN graphs sg ON sg.uuid = sn.graph_uuid AND sg.deleted_at IS NULL
	WHERE r.kind = 'citation'
	GROUP BY sn.author_uuid`

	expressionSub := `SELECT
		n.author_uuid AS user_uuid,
		COUNT(DISTINCT n.uuid) AS expression_count
	FROM action_nodes n
	JOIN graphs g ON g.uuid = n.graph_uuid AND g.deleted_at IS NULL
	JOIN action_document_states s ON s.node_uuid = n.uuid AND s.kind = 'expression'
	JOIN action_document_versions v ON v.uuid = s.effective_version_uuid
	WHERE TRIM(v.markdown) <> ''
	GROUP BY n.author_uuid`

	activitySub := `SELECT
		n.author_uuid AS user_uuid,
		MAX(n.created_at) AS recent_action_at
	FROM action_nodes n
	JOIN graphs g ON g.uuid = n.graph_uuid AND g.deleted_at IS NULL
	GROUP BY n.author_uuid`

	query := base.
		Joins("LEFT JOIN (" + citationSub + ") c ON c.user_uuid = u.uuid").
		Joins("LEFT JOIN (" + expressionSub + ") e ON e.user_uuid = u.uuid").
		Joins("LEFT JOIN (" + activitySub + ") a ON a.user_uuid = u.uuid").
		Select(`u.uuid AS user_uuid,
			COALESCE(c.citation_count, 0) AS citation_count,
			COALESCE(c.adopt_count, 0) AS adopt_count,
			COALESCE(c.doubt_count, 0) AS doubt_count,
			COALESCE(c.reject_count, 0) AS reject_count,
			COALESCE(e.expression_count, 0) AS expression_count`)

	if len(terms) > 0 {
		firstLike := "%" + escapeLike(terms[0]) + "%"
		query = query.Order(gorm.Expr("CASE WHEN u.name LIKE ? THEN 0 ELSE 1 END ASC", firstLike))
	}
	if sort == "recent" {
		query = query.Order("COALESCE(a.recent_action_at, u.created_at) DESC, COALESCE(c.citation_count, 0) DESC, COALESCE(e.expression_count, 0) DESC, u.uuid DESC")
	} else {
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
	err = db.Table("action_nodes AS n").
		Joins("JOIN graphs g ON g.uuid = n.graph_uuid AND g.deleted_at IS NULL").
		Joins("JOIN action_references r ON r.source_node_uuid = n.uuid AND r.kind = 'citation'").
		Joins("JOIN graphs rg ON rg.uuid = r.graph_uuid AND rg.deleted_at IS NULL").
		Joins("LEFT JOIN action_document_states s ON s.node_uuid = n.uuid AND s.kind = 'expression'").
		Joins("LEFT JOIN action_document_versions v ON v.uuid = s.effective_version_uuid").
		Where("n.author_uuid IN ?", userIDs).
		Select("n.uuid, n.graph_uuid, g.title AS graph_title, n.author_uuid, n.expression_title, COALESCE(v.markdown, '') AS expression_markdown, COUNT(DISTINCT r.uuid) AS citation_count").
		Group("n.uuid, n.graph_uuid, g.title, n.author_uuid, n.expression_title, v.markdown").
		Order("citation_count DESC, MAX(n.created_at) DESC, n.uuid DESC").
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
			AdoptCount:      row.AdoptCount,
			DoubtCount:      row.DoubtCount,
			RejectCount:     row.RejectCount,
			ExpressionCount: row.ExpressionCount,
			TopExpressions:  top,
		})
	}
	return items, int(total), nil
}
