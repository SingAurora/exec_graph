// Package problem 实现行动图下问题与 AI 评审记录的 GORM 持久化。
package problem

import (
	"context"
	"errors"
	"strings"

	"github.com/singaurora/exec-graph/backend/internal/application/catalogue"
	"github.com/singaurora/exec-graph/backend/internal/application/identity"
	app "github.com/singaurora/exec-graph/backend/internal/application/problem"
	mediacatalogue "github.com/singaurora/exec-graph/backend/internal/infrastructure/persistence/catalogue"
	"github.com/singaurora/exec-graph/backend/internal/infrastructure/persistence/model"
	notificationpersist "github.com/singaurora/exec-graph/backend/internal/infrastructure/persistence/notification"
	"github.com/singaurora/exec-graph/backend/internal/infrastructure/persistence/transaction"
	"github.com/singaurora/exec-graph/backend/internal/shared/fault"
	"github.com/singaurora/exec-graph/backend/internal/shared/timezone"
	"gorm.io/gorm"
)

// Repository 持有数据库连接，负责问题域读取和事务提供。
type Repository struct{ db *gorm.DB }

// New 创建问题持久层仓储。
func New(db *gorm.DB) *Repository { return &Repository{db: db} }

type problemTransaction struct{ *transaction.Scope }

// Within 在账号锁及数据库事务内执行写入。
func (r *Repository) Within(ctx context.Context, actor identity.Actor, run func(app.Transaction) error) error {
	return transaction.Within(ctx, r.db, actor, func(scope *transaction.Scope) error {
		return run(&problemTransaction{scope})
	})
}

// ListProblems 分页返回图下问题列表，支持标题和规则关键词检索及排序。
func (r *Repository) ListProblems(ctx context.Context, graphID, keyword, sort string, page, size int) (app.ProblemPage, error) {
	db := r.db.WithContext(ctx)
	var graph model.Graph
	if err := db.Select("uuid").Where("uuid = ? AND deleted_at IS NULL", graphID).Take(&graph).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return app.ProblemPage{}, fault.New(fault.NotFound, "引文图不存在")
		}
		return app.ProblemPage{}, err
	}
	base := db.Model(&model.GraphProblem{}).Where("graph_uuid = ?", graphID)
	terms := strings.Fields(keyword)
	var firstLike string
	for _, term := range terms {
		like := "%" + escapeLike(term) + "%"
		if firstLike == "" {
			firstLike = like
		}
		base = base.Where("(title LIKE ? OR rule_text LIKE ?)", like, like)
	}
	var total int64
	if err := base.Count(&total).Error; err != nil {
		return app.ProblemPage{}, err
	}
	if total == 0 {
		return app.ProblemPage{Items: []app.ProblemView{}, Total: 0, Page: page, PageSize: size, HasMore: false}, nil
	}
	query := base
	if firstLike != "" {
		query = query.Order(gorm.Expr("CASE WHEN title LIKE ? THEN 0 ELSE 1 END ASC", firstLike))
	}
	query = applyProblemOrder(query, "", sort)
	var rows []model.GraphProblem
	if err := query.Offset((page - 1) * size).Limit(size).Find(&rows).Error; err != nil {
		return app.ProblemPage{}, err
	}
	views, err := hydrateProblems(db, rows, false)
	if err != nil {
		return app.ProblemPage{}, err
	}
	return app.ProblemPage{
		Items:    views,
		Total:    total,
		Page:     page,
		PageSize: size,
		HasMore:  int64(page*size) < total,
	}, nil
}

// ListByAuthor 分页读取指定用户发起的问题列表，排除已删除图，支持标题和规则关键词检索及排序。
func (r *Repository) ListByAuthor(ctx context.Context, authorID, keyword, sort string, page, size int) (app.ProblemPage, error) {
	db := r.db.WithContext(ctx)
	base := db.Table("graph_problems AS p").
		Joins("JOIN graphs g ON g.uuid = p.graph_uuid AND g.deleted_at IS NULL").
		Where("p.author_uuid = ?", authorID)

	terms := strings.Fields(keyword)
	var firstLike string
	for _, term := range terms {
		like := "%" + escapeLike(term) + "%"
		if firstLike == "" {
			firstLike = like
		}
		base = base.Where("(p.title LIKE ? OR p.rule_text LIKE ?)", like, like)
	}

	var total int64
	if err := base.Count(&total).Error; err != nil {
		return app.ProblemPage{}, err
	}
	if total == 0 {
		return app.ProblemPage{Items: []app.ProblemView{}, Total: 0, Page: page, PageSize: size, HasMore: false}, nil
	}

	query := base.Select("p.*")
	if firstLike != "" {
		query = query.Order(gorm.Expr("CASE WHEN p.title LIKE ? THEN 0 ELSE 1 END ASC", firstLike))
	}
	query = applyProblemOrder(query, "p.", sort)
	var rows []model.GraphProblem
	if err := query.Offset((page - 1) * size).Limit(size).Find(&rows).Error; err != nil {
		return app.ProblemPage{}, err
	}
	views, err := hydrateProblems(db, rows, false)
	if err != nil {
		return app.ProblemPage{}, err
	}
	return app.ProblemPage{
		Items:    views,
		Total:    total,
		Page:     page,
		PageSize: size,
		HasMore:  int64(page*size) < total,
	}, nil
}

func applyProblemOrder(query *gorm.DB, prefix, sort string) *gorm.DB {
	switch sort {
	case app.FeedSortAnswers:
		return query.Order(prefix + "answer_count DESC, " + prefix + "last_activity_at DESC, " + prefix + "id DESC")
	default:
		return query.Order(prefix + "last_activity_at DESC, " + prefix + "id DESC")
	}
}

// ListFeed 跨公开引文图分页读取发现页问题列表，支持多词关键词检索和最多回答/最新演进排序。
func (r *Repository) ListFeed(ctx context.Context, keyword, sort string, page, size int) (app.ProblemPage, error) {
	db := r.db.WithContext(ctx)
	base := db.Table("graph_problems AS p").
		Joins("JOIN graphs g ON g.uuid = p.graph_uuid AND g.deleted_at IS NULL")

	terms := strings.Fields(keyword)
	var firstLike string
	for _, term := range terms {
		like := "%" + escapeLike(term) + "%"
		if firstLike == "" {
			firstLike = like
		}
		base = base.Where("(p.title LIKE ? OR p.rule_text LIKE ?)", like, like)
	}

	var total int64
	if err := base.Count(&total).Error; err != nil {
		return app.ProblemPage{}, err
	}
	if total == 0 {
		return app.ProblemPage{Items: []app.ProblemView{}, Total: 0, Page: page, PageSize: size, HasMore: false}, nil
	}

	query := base.Select("p.*")
	if firstLike != "" {
		query = query.Order(gorm.Expr("CASE WHEN p.title LIKE ? THEN 0 ELSE 1 END ASC", firstLike))
	}
	switch sort {
	case app.FeedSortAnswers:
		query = query.Order("p.answer_count DESC, p.last_activity_at DESC, p.id DESC")
	default:
		query = query.Order("p.last_activity_at DESC, p.id DESC")
	}

	var rows []model.GraphProblem
	if err := query.Offset((page - 1) * size).Limit(size).Find(&rows).Error; err != nil {
		return app.ProblemPage{}, err
	}
	views, err := hydrateProblems(db, rows, false)
	if err != nil {
		return app.ProblemPage{}, err
	}
	return app.ProblemPage{
		Items:    views,
		Total:    total,
		Page:     page,
		PageSize: size,
		HasMore:  int64(page*size) < total,
	}, nil
}

// GetProblem 读取单个问题详情及置顶当前最佳回答（含完整推理链）。
func (r *Repository) GetProblem(ctx context.Context, problemID string) (app.ProblemView, error) {
	return getProblemView(r.db.WithContext(ctx), problemID)
}

func (t *problemTransaction) ProblemView(problemID string) (app.ProblemView, error) {
	return getProblemView(t.DB, problemID)
}

func (t *problemTransaction) CheckGraphExists(graphID string) error {
	var graph model.Graph
	err := t.DB.Select("uuid").Where("uuid = ? AND deleted_at IS NULL", graphID).Take(&graph).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return fault.New(fault.NotFound, "引文图不存在")
	}
	return err
}

func (t *problemTransaction) CreateProblem(record app.CreateRecord) error {
	kind := record.Kind
	if kind == "" {
		kind = app.KindDefine
	}
	row := model.GraphProblem{
		UUID:           record.ID,
		GraphUUID:      record.GraphID,
		AuthorUUID:     record.ActorID,
		Kind:           kind,
		Title:          record.Title,
		RuleText:       record.RuleText,
		Version:        1,
		LastActivityAt: record.Now,
		CreatedAt:      record.Now,
		UpdatedAt:      record.Now,
	}
	return t.DB.Create(&row).Error
}

func (t *problemTransaction) UpdateProblem(record app.UpdateRecord) error {
	var row model.GraphProblem
	err := t.DB.Where("uuid = ?", record.ProblemID).Take(&row).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return fault.New(fault.NotFound, "问题不存在")
	}
	if err != nil {
		return err
	}
	if row.AuthorUUID != record.ActorID {
		return fault.New(fault.Forbidden, "只有问题发起人才能修改问题规则")
	}
	if _, err := t.LockGraph(row.GraphUUID); err != nil {
		return err
	}
	if row.Version != record.ExpectedVersion {
		return fault.New(fault.Conflict, "问题内容已变化，请刷新后重试")
	}
	kind := record.Kind
	if kind == "" {
		kind = app.KindDefine
	}
	currentKind := row.Kind
	if currentKind == "" {
		currentKind = app.KindDefine
	}
	ruleChanged := row.RuleText != record.RuleText
	if !ruleChanged && row.Title == record.Title && currentKind == kind {
		return nil
	}
	res := t.DB.Model(&model.GraphProblem{}).
		Where("uuid = ? AND version = ?", record.ProblemID, record.ExpectedVersion).
		Updates(map[string]any{
			"kind":       kind,
			"title":      record.Title,
			"rule_text":  record.RuleText,
			"version":    record.ExpectedVersion + 1,
			"updated_at": record.Now,
		})
	if res.Error != nil {
		return res.Error
	}
	if res.RowsAffected == 0 {
		return fault.New(fault.Conflict, "问题内容已变化，请刷新后重试")
	}
	if ruleChanged {
		return notificationpersist.WriteProblemRule(t.DB, row, record.Title, record.ExpectedVersion+1)
	}
	return nil
}

func getProblemView(db *gorm.DB, problemID string) (app.ProblemView, error) {
	var row model.GraphProblem
	err := db.Table("graph_problems AS p").
		Select("p.*").
		Joins("JOIN graphs g ON g.uuid = p.graph_uuid AND g.deleted_at IS NULL").
		Where("p.uuid = ?", problemID).
		Take(&row).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return app.ProblemView{}, fault.New(fault.NotFound, "问题不存在")
	}
	if err != nil {
		return app.ProblemView{}, err
	}
	views, err := hydrateProblems(db, []model.GraphProblem{row}, true)
	if err != nil {
		return app.ProblemView{}, err
	}
	return views[0], nil
}

func hydrateProblems(db *gorm.DB, rows []model.GraphProblem, includeCitations bool) ([]app.ProblemView, error) {
	if len(rows) == 0 {
		return []app.ProblemView{}, nil
	}
	userIDs := make([]string, 0, len(rows)*2)
	bestAnswerIDs := make([]string, 0, len(rows))
	for _, row := range rows {
		userIDs = append(userIDs, row.AuthorUUID)
		if row.BestAnswerUUID != nil && *row.BestAnswerUUID != "" {
			bestAnswerIDs = append(bestAnswerIDs, *row.BestAnswerUUID)
		}

	}

	bestByID := map[string]app.AnswerView{}
	if len(bestAnswerIDs) > 0 {
		var bestRows []model.ProblemAnswer
		if err := db.Where("uuid IN ?", bestAnswerIDs).Find(&bestRows).Error; err != nil {
			return nil, err
		}
		hydratedBest, err := hydrateAnswers(db, bestRows, map[string]string{}, includeCitations)
		if err != nil {
			return nil, err
		}
		for _, item := range hydratedBest {
			item.IsCurrentBest = true
			bestByID[item.UUID] = item
		}
	}

	profiles, err := loadProfiles(db, userIDs)
	if err != nil {
		return nil, err
	}

	graphIDs := make([]string, 0, len(rows))
	problemIDs := make([]string, 0, len(rows))
	for _, row := range rows {
		graphIDs = append(graphIDs, row.GraphUUID)
		problemIDs = append(problemIDs, row.UUID)
	}
	graphTitleByID, err := loadGraphTitles(db, graphIDs)
	if err != nil {
		return nil, err
	}
	followerCounts, err := loadProblemFollowerCounts(db, problemIDs)
	if err != nil {
		return nil, err
	}

	out := make([]app.ProblemView, 0, len(rows))
	for _, row := range rows {
		kind := row.Kind
		if kind != app.KindDiscuss {
			kind = app.KindDefine
		}
		view := app.ProblemView{
			UUID:           row.UUID,
			GraphUUID:      row.GraphUUID,
			GraphTitle:     graphTitleByID[row.GraphUUID],
			AuthorUUID:     row.AuthorUUID,
			Author:         profiles[row.AuthorUUID],
			Kind:           kind,
			Title:          row.Title,
			RuleText:       row.RuleText,
			BestGeneration: row.BestGeneration,
			AnswerCount:    row.AnswerCount,
			FollowerCount:  followerCounts[row.UUID],
			Version:        row.Version,
			LastActivityAt: timezone.InChina(row.LastActivityAt),
			CreatedAt:      timezone.InChina(row.CreatedAt),
			UpdatedAt:      timezone.InChina(row.UpdatedAt),
		}
		if row.BestAnswerUUID != nil {
			view.BestAnswerUUID = *row.BestAnswerUUID
			if best, ok := bestByID[*row.BestAnswerUUID]; ok {
				copyBest := best
				view.BestAnswer = &copyBest
			}
		}
		if row.BestNodeUUID != nil {
			view.BestNodeUUID = *row.BestNodeUUID
		}
		out = append(out, view)
	}
	return out, nil
}

func loadProblemFollowerCounts(db *gorm.DB, problemIDs []string) (map[string]int64, error) {
	ids := uniqueStrings(problemIDs)
	out := make(map[string]int64, len(ids))
	if len(ids) == 0 {
		return out, nil
	}
	type followStat struct {
		ProblemUUID string
		Count       int64
	}
	var stats []followStat
	if err := db.Table("problem_follows").
		Select("problem_uuid, COUNT(*) AS count").
		Where("problem_uuid IN ?", ids).
		Group("problem_uuid").
		Scan(&stats).Error; err != nil {
		return nil, err
	}
	for _, stat := range stats {
		out[stat.ProblemUUID] = stat.Count
	}
	return out, nil
}

func loadProfiles(db *gorm.DB, rawIDs []string) (map[string]*catalogue.ProfileView, error) {
	ids := uniqueStrings(rawIDs)
	out := make(map[string]*catalogue.ProfileView, len(ids))
	if len(ids) == 0 {
		return out, nil
	}
	var users []model.User
	if err := db.Where("uuid IN ?", ids).Find(&users).Error; err != nil {
		return nil, err
	}
	for _, user := range users {
		avatar := ""
		if u := mediacatalogue.MediaURL(user.AvatarAssetUUID); u != nil {
			avatar = *u
		}
		out[user.UUID] = &catalogue.ProfileView{ID: user.UUID, Name: user.Name, Avatar: avatar}
	}
	return out, nil
}

func uniqueStrings(values []string) []string {
	seen := make(map[string]bool, len(values))
	out := make([]string, 0, len(values))
	for _, value := range values {
		if value == "" || seen[value] {
			continue
		}
		seen[value] = true
		out = append(out, value)
	}
	return out
}

func loadGraphTitles(db *gorm.DB, rawIDs []string) (map[string]string, error) {
	ids := uniqueStrings(rawIDs)
	out := make(map[string]string, len(ids))
	if len(ids) == 0 {
		return out, nil
	}
	var graphs []model.Graph
	if err := db.Select("uuid", "title").Where("uuid IN ?", ids).Find(&graphs).Error; err != nil {
		return nil, err
	}
	for _, graph := range graphs {
		out[graph.UUID] = graph.Title
	}
	return out, nil
}

var likeEscaper = strings.NewReplacer(`\`, `\\`, `%`, `\%`, `_`, `\_`)

func escapeLike(value string) string {
	return likeEscaper.Replace(value)
}
