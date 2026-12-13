package catalogue

import (
	"context"
	"errors"
	"time"

	app "github.com/singaurora/exec-graph/backend/internal/application/catalogue"
	"github.com/singaurora/exec-graph/backend/internal/infrastructure/persistence/model"
	"github.com/singaurora/exec-graph/backend/internal/shared/fault"
	"github.com/singaurora/exec-graph/backend/internal/shared/timezone"
	"gorm.io/gorm"
)

// GraphsPage 在数据库层筛选、排序和分页图目录。
func (r *Repository) GraphsPage(ctx context.Context, filter, keyword, order, userUUID string, offset, limit int) ([]app.GraphView, int, error) {
	query := r.db.WithContext(ctx).Model(&model.Graph{}).Where("graphs.deleted_at IS NULL")
	switch filter {
	case "owned":
		query = query.Where("graphs.owner_uuid = ?", userUUID)
	case "joined":
		query = query.Where("EXISTS (SELECT 1 FROM expressions e WHERE e.graph_uuid = graphs.uuid AND e.author_uuid = ? AND e.deleted_at IS NULL)", userUUID)
	}
	terms := splitSearchTerms(keyword)
	for _, term := range terms {
		like := "%" + escapeLike(term) + "%"
		query = query.Where("(graphs.title LIKE ? OR graphs.description LIKE ?)", like, like)
	}
	var total int64
	if err := query.Count(&total).Error; err != nil {
		return nil, 0, err
	}
	if len(terms) > 0 {
		firstLike := "%" + escapeLike(terms[0]) + "%"
		query = query.Order(gorm.Expr("CASE WHEN graphs.title LIKE ? THEN 0 ELSE 1 END ASC", firstLike))
	}
	activity := "COALESCE((SELECT MAX(e.created_at) FROM expressions e WHERE e.graph_uuid = graphs.uuid AND e.deleted_at IS NULL), graphs.created_at)"
	participants := "(SELECT COUNT(DISTINCT e.author_uuid) FROM expressions e WHERE e.graph_uuid = graphs.uuid AND e.deleted_at IS NULL)"
	switch order {
	case "participants":
		query = query.Order(participants + " DESC, " + activity + " DESC, graphs.uuid DESC")
	default:
		query = query.Order(activity + " DESC, graphs.uuid DESC")
	}
	var rows []model.Graph
	if err := query.Offset(offset).Limit(limit).Find(&rows).Error; err != nil {
		return nil, 0, err
	}
	views, err := r.graphs(ctx, rows)
	return views, int(total), err
}

// GraphsForAuthor 读取某用户发起的图；空图也应出现在个人主页。
func (r *Repository) GraphsForAuthor(ctx context.Context, userUUID string) ([]app.GraphView, error) {
	var rows []model.Graph
	err := r.db.WithContext(ctx).Where("deleted_at IS NULL AND graphs.owner_uuid = ?", userUUID).Order("created_at DESC, uuid DESC").Find(&rows).Error
	if err != nil {
		return nil, err
	}
	return r.graphs(ctx, rows)
}

// GraphsForAuthorPage 在数据库层按关键词检索、排序并分页读取某用户发起的图，图标题命中优先于简介命中。
func (r *Repository) GraphsForAuthorPage(ctx context.Context, userUUID, keyword, order string, offset, limit int) ([]app.GraphView, int, error) {
	query := r.db.WithContext(ctx).Model(&model.Graph{}).Where("graphs.deleted_at IS NULL AND graphs.owner_uuid = ?", userUUID)
	terms := splitSearchTerms(keyword)
	for _, term := range terms {
		like := "%" + escapeLike(term) + "%"
		query = query.Where("(graphs.title LIKE ? OR graphs.description LIKE ?)", like, like)
	}
	var total int64
	if err := query.Count(&total).Error; err != nil {
		return nil, 0, err
	}
	if total == 0 {
		return []app.GraphView{}, 0, nil
	}
	if len(terms) > 0 {
		firstLike := "%" + escapeLike(terms[0]) + "%"
		query = query.Order(gorm.Expr("CASE WHEN graphs.title LIKE ? THEN 0 ELSE 1 END ASC", firstLike))
	}
	activity := "COALESCE((SELECT MAX(e.created_at) FROM expressions e WHERE e.graph_uuid = graphs.uuid AND e.deleted_at IS NULL), graphs.created_at)"
	participants := "(SELECT COUNT(DISTINCT e.author_uuid) FROM expressions e WHERE e.graph_uuid = graphs.uuid AND e.deleted_at IS NULL)"
	switch order {
	case "participants":
		query = query.Order(participants + " DESC, " + activity + " DESC, graphs.uuid DESC")
	default:
		query = query.Order(activity + " DESC, graphs.uuid DESC")
	}
	var rows []model.Graph
	if err := query.Offset(offset).Limit(limit).Find(&rows).Error; err != nil {
		return nil, 0, err
	}
	views, err := r.graphs(ctx, rows)
	return views, int(total), err
}

// GraphsForFollowing 只读取用户明确关注的图；关注用户不进入图列表。
func (r *Repository) GraphsForFollowing(ctx context.Context, userUUID string) ([]app.GraphView, error) {
	var rows []model.Graph
	err := r.db.WithContext(ctx).Where("deleted_at IS NULL AND EXISTS (SELECT 1 FROM graph_follows f WHERE f.graph_uuid = graphs.uuid AND f.user_uuid = ?)", userUUID).Order("created_at DESC, uuid DESC").Find(&rows).Error
	if err != nil {
		return nil, err
	}
	return r.graphs(ctx, rows)
}

// Graph 支持显式演示 alias 到 UUID 映射。
func (r *Repository) Graph(ctx context.Context, value string) (app.GraphView, error) {
	uuid, err := r.resolve(ctx, "graph", value)
	if err != nil {
		return app.GraphView{}, err
	}
	var graph model.Graph
	err = r.db.WithContext(ctx).Where("uuid = ? AND deleted_at IS NULL", uuid).Take(&graph).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return app.GraphView{}, fault.New(fault.NotFound, "引文图不存在")
	}
	if err != nil {
		return app.GraphView{}, err
	}
	views, err := r.graphs(ctx, []model.Graph{graph})
	if err != nil {
		return app.GraphView{}, err
	}
	return views[0], nil
}

func (r *Repository) graphs(ctx context.Context, graphs []model.Graph) ([]app.GraphView, error) {
	result := make([]app.GraphView, 0, len(graphs))
	ids := make([]string, 0, len(graphs))
	for _, g := range graphs {
		ids = append(ids, g.UUID)
	}
	if len(ids) == 0 {
		return result, nil
	}
	var members []model.Expression
	if err := r.db.WithContext(ctx).Select("graph_uuid, author_uuid").Where("graph_uuid IN ? AND deleted_at IS NULL", ids).Group("graph_uuid, author_uuid").Order("author_uuid").Find(&members).Error; err != nil {
		return nil, err
	}
	participants := map[string][]string{}
	for _, m := range members {
		participants[m.GraphUUID] = append(participants[m.GraphUUID], m.AuthorUUID)
	}
	type exprStat struct {
		GraphUUID       string
		ExpressionCount int
		LastActionAt    *time.Time
	}
	var exprStats []exprStat
	if err := r.db.WithContext(ctx).Table("expressions").
		Select("graph_uuid, COUNT(*) AS expression_count, MAX(created_at) AS last_action_at").
		Where("graph_uuid IN ? AND deleted_at IS NULL", ids).
		Group("graph_uuid").
		Scan(&exprStats).Error; err != nil {
		return nil, err
	}
	expressionCounts, lastActions := map[string]int{}, map[string]*time.Time{}
	for _, stat := range exprStats {
		expressionCounts[stat.GraphUUID] = stat.ExpressionCount
		lastActions[stat.GraphUUID] = stat.LastActionAt
	}
	type problemStat struct {
		GraphUUID    string
		ProblemCount int
	}
	var problemStats []problemStat
	if err := r.db.WithContext(ctx).Table("graph_problems").
		Select("graph_uuid, COUNT(*) AS problem_count").
		Where("graph_uuid IN ?", ids).
		Group("graph_uuid").
		Scan(&problemStats).Error; err != nil {
		return nil, err
	}
	problemCounts := map[string]int{}
	for _, stat := range problemStats {
		problemCounts[stat.GraphUUID] = stat.ProblemCount
	}
	for _, g := range graphs {
		people := participants[g.UUID]
		if people == nil {
			people = []string{}
		}
		var lastActionAt *time.Time
		if value := lastActions[g.UUID]; value != nil {
			china := timezone.InChina(*value)
			lastActionAt = &china
		}
		result = append(result, app.GraphView{ID: g.UUID, OwnerID: g.OwnerUUID, ParticipantIDs: people, ProblemCount: problemCounts[g.UUID], ExpressionCount: expressionCounts[g.UUID], ParticipantCount: len(people), LastActionAt: lastActionAt, Title: g.Title, Description: g.Description, DescriptionMarkdown: g.DescriptionMarkdown, Avatar: MediaURL(g.AvatarAssetUUID), BackgroundImage: MediaURL(g.CoverAssetUUID), AvatarAssetID: g.AvatarAssetUUID, BackgroundAssetID: g.CoverAssetUUID, ExpressionPrompt: g.ExpressionPrompt, ContextGuide: "", Version: g.Version, CreatedAt: timezone.InChina(g.CreatedAt), UpdatedAt: timezone.InChina(g.UpdatedAt)})
	}
	return result, nil
}
