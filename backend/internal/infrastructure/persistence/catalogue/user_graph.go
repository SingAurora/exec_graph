package catalogue

import (
	"context"

	app "github.com/singaurora/exec-graph/backend/internal/application/catalogue"
	"github.com/singaurora/exec-graph/backend/internal/infrastructure/persistence/model"
)

const feedUserGraphBackfillMinNodes = 12

// FeedUserGraph 聚合发现页全站用户引用图谱：严格按「被他人引用次数（排除自引）」突出核心作者，
// 在早期被引用作者偏少时自动补充近期发布过公开观点的活跃作者作为外圈节点，并汇总节点间的跨图互引连线。
func (r *Repository) FeedUserGraph(ctx context.Context, limit int) (app.FeedUserGraphView, error) {
	out := app.FeedUserGraphView{
		Nodes: []app.FeedUserGraphNodeView{},
		Edges: []app.FeedUserGraphEdgeView{},
	}
	db := r.db.WithContext(ctx)

	// 1. 统计全站有效跨作者被引用次数（排除本人自引与软删除）
	citationSub := `SELECT
		se.author_uuid AS user_uuid,
		COUNT(DISTINCT ec.uuid) AS citation_count
	FROM expression_citations ec
	JOIN graphs rg ON rg.uuid = ec.graph_uuid AND rg.deleted_at IS NULL
	JOIN expressions se ON se.uuid = ec.source_expression_uuid AND se.deleted_at IS NULL
	JOIN expressions te ON te.uuid = ec.target_expression_uuid AND te.deleted_at IS NULL
	WHERE se.author_uuid <> te.author_uuid
	GROUP BY se.author_uuid`

	expressionSub := `SELECT
		e.author_uuid AS user_uuid,
		COUNT(DISTINCT e.uuid) AS expression_count,
		MAX(e.created_at) AS recent_expression_at
	FROM expressions e
	JOIN graphs g ON g.uuid = e.graph_uuid AND g.deleted_at IS NULL
	WHERE e.deleted_at IS NULL
	GROUP BY e.author_uuid`

	type rankRow struct {
		UserUUID        string `gorm:"column:user_uuid"`
		CitationCount   int    `gorm:"column:citation_count"`
		ExpressionCount int    `gorm:"column:expression_count"`
	}
	var allCited []rankRow
	if err := db.Table("users AS u").
		Joins("JOIN (" + citationSub + ") c ON c.user_uuid = u.uuid").
		Joins("LEFT JOIN (" + expressionSub + ") e ON e.user_uuid = u.uuid").
		Where("u.disabled_at IS NULL").
		Select("u.uuid AS user_uuid, c.citation_count, COALESCE(e.expression_count, 0) AS expression_count").
		Order("c.citation_count DESC, COALESCE(e.expression_count, 0) DESC, u.uuid ASC").
		Scan(&allCited).Error; err != nil {
		return out, err
	}

	for _, row := range allCited {
		out.TotalCitations += row.CitationCount
	}

	selected := make([]rankRow, 0, min(limit, max(len(allCited), feedUserGraphBackfillMinNodes)))
	seen := make(map[string]struct{}, limit)
	for _, row := range allCited {
		if len(selected) >= limit {
			break
		}
		selected = append(selected, row)
		seen[row.UserUUID] = struct{}{}
	}

	// 冷启动兜底：当全站被他人引用过的作者不足 12 人时，用近期发过公开观点的活跃作者补齐外圈（不超过 limit）。
	targetMin := min(limit, feedUserGraphBackfillMinNodes)
	if len(selected) < targetMin {
		var activeRows []rankRow
		if err := db.Table("users AS u").
			Joins("JOIN (" + expressionSub + ") e ON e.user_uuid = u.uuid").
			Where("u.disabled_at IS NULL").
			Select("u.uuid AS user_uuid, 0 AS citation_count, e.expression_count").
			Order("e.expression_count DESC, e.recent_expression_at DESC, u.uuid ASC").
			Limit(targetMin + len(selected)).
			Scan(&activeRows).Error; err != nil {
			return out, err
		}
		for _, row := range activeRows {
			if len(selected) >= targetMin {
				break
			}
			if _, ok := seen[row.UserUUID]; ok {
				continue
			}
			selected = append(selected, row)
			seen[row.UserUUID] = struct{}{}
		}
	}

	if len(selected) == 0 {
		return out, nil
	}
	out.TotalUsers = max(len(allCited), len(selected))

	userIDs := make([]string, len(selected))
	for i, row := range selected {
		userIDs[i] = row.UserUUID
	}

	// 2. 装配公开作者资料
	var userModels []model.User
	if err := db.Where("uuid IN ? AND disabled_at IS NULL", userIDs).Find(&userModels).Error; err != nil {
		return out, err
	}
	userByID := make(map[string]model.User, len(userModels))
	for _, u := range userModels {
		userByID[u.UUID] = u
	}

	// 3. 使用窗口函数在数据库侧直接为每位入选作者取 1 条最受他人引用的代表观点标题
	type topExprRow struct {
		AuthorUUID    string `gorm:"column:author_uuid"`
		Title         string `gorm:"column:title"`
		GraphTitle    string `gorm:"column:graph_title"`
		CitationCount int64  `gorm:"column:citation_count"`
	}
	var topRows []topExprRow
	if err := db.Raw(`SELECT author_uuid, title, graph_title, citation_count FROM (
		SELECT
			e.author_uuid,
			e.title,
			g.title AS graph_title,
			COUNT(DISTINCT CASE WHEN te.uuid IS NOT NULL THEN ec.uuid END) AS citation_count,
			ROW_NUMBER() OVER (
				PARTITION BY e.author_uuid
				ORDER BY COUNT(DISTINCT CASE WHEN te.uuid IS NOT NULL THEN ec.uuid END) DESC, e.created_at DESC, e.id DESC
			) AS rn
		FROM expressions e
		JOIN graphs g ON g.uuid = e.graph_uuid AND g.deleted_at IS NULL
		LEFT JOIN expression_citations ec ON ec.source_expression_uuid = e.uuid
		LEFT JOIN expressions te ON te.uuid = ec.target_expression_uuid AND te.deleted_at IS NULL AND te.author_uuid <> e.author_uuid
		WHERE e.deleted_at IS NULL AND e.author_uuid IN ?
		GROUP BY e.id, e.uuid, e.author_uuid, e.title, g.title, e.created_at
	) ranked WHERE rn = 1`, userIDs).Scan(&topRows).Error; err != nil {
		return out, err
	}
	topExprByUser := make(map[string]topExprRow, len(topRows))
	for _, row := range topRows {
		topExprByUser[row.AuthorUUID] = row
	}

	nodes := make([]app.FeedUserGraphNodeView, 0, len(selected))
	for _, row := range selected {
		u, ok := userByID[row.UserUUID]
		if !ok {
			continue
		}
		avatar := ""
		if url := MediaURL(u.AvatarAssetUUID); url != nil {
			avatar = *url
		}
		top := topExprByUser[row.UserUUID]
		nodes = append(nodes, app.FeedUserGraphNodeView{
			UUID:                    u.UUID,
			Name:                    u.Name,
			Avatar:                  avatar,
			Bio:                     u.BiographyMarkdown,
			CitationCount:           row.CitationCount,
			ExpressionCount:         row.ExpressionCount,
			TopExpressionTitle:      top.Title,
			TopExpressionGraphTitle: top.GraphTitle,
		})
	}
	out.Nodes = nodes

	// 4. 聚合入选作者两两之间的跨图引用互动边（无向合计数）
	type edgeRow struct {
		FromUserUUID     string `gorm:"column:from_user_uuid"`
		ToUserUUID       string `gorm:"column:to_user_uuid"`
		InteractionCount int    `gorm:"column:interaction_count"`
	}
	var edgeRows []edgeRow
	if err := db.Table("expression_citations AS ec").
		Select("LEAST(se.author_uuid, te.author_uuid) AS from_user_uuid, GREATEST(se.author_uuid, te.author_uuid) AS to_user_uuid, COUNT(*) AS interaction_count").
		Joins("JOIN graphs rg ON rg.uuid = ec.graph_uuid AND rg.deleted_at IS NULL").
		Joins("JOIN expressions se ON se.uuid = ec.source_expression_uuid AND se.deleted_at IS NULL").
		Joins("JOIN expressions te ON te.uuid = ec.target_expression_uuid AND te.deleted_at IS NULL").
		Where("se.author_uuid IN ? AND te.author_uuid IN ? AND se.author_uuid <> te.author_uuid", userIDs, userIDs).
		Group("from_user_uuid, to_user_uuid").
		Order("interaction_count DESC, from_user_uuid ASC, to_user_uuid ASC").
		Scan(&edgeRows).Error; err != nil {
		return out, err
	}
	edges := make([]app.FeedUserGraphEdgeView, 0, len(edgeRows))
	for _, e := range edgeRows {
		edges = append(edges, app.FeedUserGraphEdgeView{
			FromUserUUID:     e.FromUserUUID,
			ToUserUUID:       e.ToUserUUID,
			InteractionCount: e.InteractionCount,
		})
	}
	out.Edges = edges
	return out, nil
}
