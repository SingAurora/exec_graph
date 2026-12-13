// Package catalogue 将 GORM 记录映射成明确的公开读取 DTO。
package catalogue

import (
	"context"
	"errors"
	"fmt"
	"net/url"
	"time"

	app "github.com/singaurora/exec-graph/backend/internal/application/catalogue"
	"github.com/singaurora/exec-graph/backend/internal/infrastructure/persistence/model"
	"github.com/singaurora/exec-graph/backend/internal/shared/fault"
	"github.com/singaurora/exec-graph/backend/internal/shared/id"
	sharedlocation "github.com/singaurora/exec-graph/backend/internal/shared/location"
	"github.com/singaurora/exec-graph/backend/internal/shared/timezone"
	"gorm.io/gorm"
)

// Repository 持有组合根注入的数据库连接。
type Repository struct{ db *gorm.DB }

// New 创建只读仓储。
func New(db *gorm.DB) *Repository { return &Repository{db: db} }

func (r *Repository) resolve(ctx context.Context, kind, value string) (string, error) {
	_ = ctx
	_ = kind
	if !id.Valid(value) {
		return "", fault.New(fault.Invalid, "资源标识必须是 UUID")
	}
	return value, nil
}

// MediaURL 生成稳定站内地址，不保存临时签名 URL。
func MediaURL(uuid *string) *string {
	if uuid == nil {
		return nil
	}
	value := "/api/commands/media/file?assetUuid=" + url.QueryEscape(*uuid)
	return &value
}

// Profile 返回指定用户的公开部分，供账户用例组合私有字段。
func (r *Repository) Profile(ctx context.Context, uuid string) (app.ProfileView, error) {
	var user model.User
	err := r.db.WithContext(ctx).Where("uuid = ?", uuid).Take(&user).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return app.ProfileView{}, fault.New(fault.NotFound, "用户不存在")
	}
	if err != nil {
		return app.ProfileView{}, err
	}
	views, err := r.profiles(ctx, []model.User{user})
	if err != nil {
		return app.ProfileView{}, err
	}
	return views[0], nil
}

func (r *Repository) profiles(ctx context.Context, users []model.User) ([]app.ProfileView, error) {
	views := make([]app.ProfileView, 0, len(users))
	ids := make([]string, 0, len(users))
	for _, u := range users {
		ids = append(ids, u.UUID)
	}
	if len(ids) == 0 {
		return views, nil
	}
	var credentials []model.UserCredential
	if err := r.db.WithContext(ctx).Where("user_uuid IN ?", ids).Find(&credentials).Error; err != nil {
		return nil, fmt.Errorf("读取用户邮箱: %w", err)
	}
	emails := make(map[string]string, len(credentials))
	for _, credential := range credentials {
		emails[credential.UserUUID] = credential.Email
	}
	var actions []model.PersonalAction
	if err := r.db.WithContext(ctx).Table("actions").Select("author_uuid, created_at").Where("deleted_at IS NULL AND author_uuid IN ?", ids).Find(&actions).Error; err != nil {
		return nil, err
	}
	days := map[string]map[string]bool{}
	for _, a := range actions {
		if days[a.AuthorUUID] == nil {
			days[a.AuthorUUID] = map[string]bool{}
		}
		days[a.AuthorUUID][a.CreatedAt.In(timezone.China).Format("2006-01-02")] = true
	}
	var latestExprs []struct {
		AuthorUUID string    `gorm:"column:author_uuid"`
		LatestAt   time.Time `gorm:"column:latest_at"`
	}
	if err := r.db.WithContext(ctx).
		Table("expressions AS e").
		Joins("JOIN graphs g ON g.uuid = e.graph_uuid AND g.deleted_at IS NULL").
		Where("e.deleted_at IS NULL AND e.author_uuid IN ?", ids).
		Select("e.author_uuid, MAX(e.created_at) AS latest_at").
		Group("e.author_uuid").
		Scan(&latestExprs).Error; err != nil {
		return nil, err
	}
	latest := make(map[string]time.Time, len(latestExprs))
	for _, row := range latestExprs {
		if !row.LatestAt.IsZero() {
			latest[row.AuthorUUID] = row.LatestAt
		}
	}
	var highlights []model.ProfileHighlight
	if err := r.db.WithContext(ctx).
		Table("profile_highlights AS h").
		Select("h.*").
		Joins("JOIN expressions e ON e.uuid = h.node_uuid AND e.deleted_at IS NULL").
		Joins("JOIN graphs g ON g.uuid = e.graph_uuid AND g.deleted_at IS NULL").
		Where("h.user_uuid IN ? AND e.author_uuid = h.user_uuid", ids).
		Order("h.position").
		Find(&highlights).Error; err != nil {
		return nil, err
	}
	selected := map[string][]string{}
	for _, h := range highlights {
		selected[h.UserUUID] = append(selected[h.UserUUID], h.NodeUUID)
	}
	for _, u := range users {
		avatar := ""
		if image := MediaURL(u.AvatarAssetUUID); image != nil {
			avatar = *image
		}
		list := selected[u.UUID]
		if list == nil {
			list = []string{}
		}
		var recentActionAt *time.Time
		if value, ok := latest[u.UUID]; ok {
			china := timezone.InChina(value)
			recentActionAt = &china
		}
		var profileLocation *app.LocationView
		if u.LocationCode != nil {
			if value, ok := sharedlocation.Lookup(*u.LocationCode); ok {
				profileLocation = &app.LocationView{Code: value.Code, ProvinceCode: value.ProvinceCode, Province: value.Province, CityCode: value.CityCode, City: value.City, DistrictCode: value.DistrictCode, District: value.District}
			}
		}
		views = append(views, app.ProfileView{ID: u.UUID, Name: u.Name, Email: emails[u.UUID], Gender: u.Gender, Bio: u.BiographyMarkdown, BioMarkdown: u.BioMarkdown, Location: profileLocation, Avatar: avatar, BackgroundImage: MediaURL(u.CoverAssetUUID), AvatarAssetID: u.AvatarAssetUUID, BackgroundAssetID: u.CoverAssetUUID, ActiveDays: len(days[u.UUID]), RecentActionAt: recentActionAt, Highlights: app.Highlights{ExpressionNodeIDs: list}})
	}
	return views, nil
}

// ProfilesByID 批量读取公开资料并按 user_uuid 映射，供其他读仓储复用。
func (r *Repository) ProfilesByID(ctx context.Context, userIDs []string) (map[string]app.ProfileView, error) {
	out := make(map[string]app.ProfileView, len(userIDs))
	if len(userIDs) == 0 {
		return out, nil
	}
	var users []model.User
	if err := r.db.WithContext(ctx).Where("uuid IN ?", userIDs).Find(&users).Error; err != nil {
		return nil, err
	}
	views, err := r.profiles(ctx, users)
	if err != nil {
		return nil, err
	}
	for _, view := range views {
		out[view.ID] = view
	}
	return out, nil
}

// Graphs 从实际行动作者推导参与人，过滤已删除图。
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
	ids := []string{}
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

// ProfileStats 计算个人资料卡与主页统计，直接聚合个人行动库、已发布表达与被引用次数。
func (r *Repository) ProfileStats(ctx context.Context, userUUID string) (app.ProfileStatsView, error) {
	var out app.ProfileStatsView
	var actions int64
	if err := r.db.WithContext(ctx).Table("actions").
		Where("author_uuid = ? AND deleted_at IS NULL", userUUID).
		Count(&actions).Error; err != nil {
		return out, err
	}
	out.Actions = int(actions)
	var expressions int64
	if err := r.db.WithContext(ctx).Table("expressions AS e").
		Joins("JOIN graphs g ON g.uuid = e.graph_uuid AND g.deleted_at IS NULL").
		Where("e.author_uuid = ? AND e.deleted_at IS NULL", userUUID).
		Count(&expressions).Error; err != nil {
		return out, err
	}
	out.Expressions = int(expressions)
	var citations int64
	if err := r.db.WithContext(ctx).Table("expression_citations AS ec").
		Joins("JOIN graphs rg ON rg.uuid = ec.graph_uuid AND rg.deleted_at IS NULL").
		Joins("JOIN expressions se ON se.uuid = ec.source_expression_uuid AND se.deleted_at IS NULL").
		Joins("JOIN expressions te ON te.uuid = ec.target_expression_uuid AND te.deleted_at IS NULL").
		Where("se.author_uuid = ?", userUUID).
		Distinct("ec.uuid").
		Count(&citations).Error; err != nil {
		return out, err
	}
	out.Citations = int(citations)
	return out, nil
}

// Following 过滤已不可用的用户和图。
func (r *Repository) Following(ctx context.Context, uuid string) (app.FollowingView, error) {
	out := app.FollowingView{UserIDs: []string{}, GraphIDs: []string{}, ProblemIDs: []string{}, Users: []app.ProfileView{}}
	if err := r.db.WithContext(ctx).Table("user_follows AS f").Joins("JOIN users u ON u.uuid = f.followed_user_uuid AND u.disabled_at IS NULL").Where("f.follower_uuid = ?", uuid).Order("f.id").Pluck("f.followed_user_uuid", &out.UserIDs).Error; err != nil {
		return out, err
	}
	err := r.db.WithContext(ctx).Table("graph_follows AS f").Joins("JOIN graphs g ON g.uuid = f.graph_uuid AND g.deleted_at IS NULL").Where("f.user_uuid = ?", uuid).Order("f.id").Pluck("f.graph_uuid", &out.GraphIDs).Error
	if err != nil {
		return out, err
	}
	if err := r.db.WithContext(ctx).Table("problem_follows AS f").
		Joins("JOIN graph_problems p ON p.uuid = f.problem_uuid").
		Joins("JOIN graphs g ON g.uuid = p.graph_uuid AND g.deleted_at IS NULL").
		Where("f.user_uuid = ?", uuid).Order("f.id").Pluck("f.problem_uuid", &out.ProblemIDs).Error; err != nil {
		return out, err
	}
	// 关注页需要的用户资料随关注集合返回，不额外拉全量目录。
	if len(out.UserIDs) > 0 {
		var users []model.User
		if err := r.db.WithContext(ctx).Where("uuid IN ? AND disabled_at IS NULL", out.UserIDs).Find(&users).Error; err != nil {
			return out, err
		}
		out.Users, err = r.profiles(ctx, users)
	}
	return out, err
}
