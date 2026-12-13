// Package problem 实现行动图下问题与 AI 评审记录的 GORM 持久化。
package problem

import (
	"context"
	"errors"
	"strings"

	"github.com/singaurora/exec-graph/backend/internal/application/identity"
	app "github.com/singaurora/exec-graph/backend/internal/application/problem"
	"github.com/singaurora/exec-graph/backend/internal/infrastructure/persistence/model"
	notificationpersist "github.com/singaurora/exec-graph/backend/internal/infrastructure/persistence/notification"
	"github.com/singaurora/exec-graph/backend/internal/infrastructure/persistence/transaction"
	"github.com/singaurora/exec-graph/backend/internal/shared/fault"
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
