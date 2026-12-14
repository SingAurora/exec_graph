package expression

import (
	"context"
	"errors"
	"strings"
	"unicode/utf8"

	app "github.com/singaurora/exec-graph/backend/internal/application/expression"
	"github.com/singaurora/exec-graph/backend/internal/infrastructure/persistence/model"
	"github.com/singaurora/exec-graph/backend/internal/shared/fault"
	"github.com/singaurora/exec-graph/backend/internal/shared/id"
	"gorm.io/gorm"
)

var _ app.ToolRepository = (*Repository)(nil)

// SearchUserActions 检索当前登录作者本人的未删除个人行动，供写作 AI 按需查找行动依据。
func (r *Repository) SearchUserActions(ctx context.Context, authorUUID, keyword string, limit int) ([]app.ActionPremise, error) {
	q := r.db.WithContext(ctx).Model(&model.PersonalAction{}).
		Where("author_uuid = ? AND deleted_at IS NULL", authorUUID)
	for _, term := range searchTerms(keyword) {
		like := "%" + escapeLike(term) + "%"
		q = q.Where("(title LIKE ? ESCAPE '\\\\' OR markdown LIKE ? ESCAPE '\\\\')", like, like)
	}
	var rows []model.PersonalAction
	if err := q.Order("created_at DESC, id DESC").Limit(limit).Find(&rows).Error; err != nil {
		return nil, err
	}
	out := make([]app.ActionPremise, 0, len(rows))
	for _, row := range rows {
		out = append(out, app.ActionPremise{
			UUID:       row.UUID,
			AuthorUUID: row.AuthorUUID,
			Title:      row.Title,
			Markdown:   row.Markdown,
			CreatedAt:  row.CreatedAt,
		})
	}
	return out, nil
}

// SearchExpressionsForTool 供写作 AI 按范围、关键词、作者名或当前用户私有标签检索公开观点。
func (r *Repository) SearchExpressionsForTool(
	ctx context.Context,
	viewerUUID, graphUUID, keyword, tag, authorName string,
	limit int,
) ([]app.StoredExpression, map[string][]string, error) {
	base := r.db.WithContext(ctx).Table("expressions AS e").
		Joins("INNER JOIN graphs AS g ON g.uuid = e.graph_uuid AND g.deleted_at IS NULL").
		Where("e.deleted_at IS NULL")
	if graphUUID != "" {
		base = base.Where("e.graph_uuid = ?", graphUUID)
	}
	if tag != "" && viewerUUID != "" {
		like := "%" + escapeLike(tag) + "%"
		base = base.Where(`EXISTS (
			SELECT 1 FROM user_expression_tags AS uet
			WHERE uet.user_uuid = ? AND uet.expression_uuid = e.uuid AND uet.tag LIKE ? ESCAPE '\\'
		)`, viewerUUID, like)
	}
	if authorName != "" {
		like := "%" + escapeLike(authorName) + "%"
		base = base.Joins("INNER JOIN users AS u ON u.uuid = e.author_uuid AND u.disabled_at IS NULL").
			Where("u.name LIKE ? ESCAPE '\\\\'", like)
	}
	for _, term := range searchTerms(keyword) {
		like := "%" + escapeLike(term) + "%"
		base = base.Where("(e.title LIKE ? ESCAPE '\\\\' OR e.markdown LIKE ? ESCAPE '\\\\')", like, like)
	}
	var rows []model.Expression
	if err := base.Select("e.*").
		Order("(SELECT COUNT(*) FROM expression_citations AS ec INNER JOIN expressions AS te ON te.uuid = ec.target_expression_uuid AND te.deleted_at IS NULL WHERE ec.source_expression_uuid = e.uuid) DESC, e.created_at DESC, e.id DESC").
		Limit(limit).
		Find(&rows).Error; err != nil {
		return nil, nil, err
	}
	items, err := r.hydrateExpressions(ctx, rows)
	if err != nil {
		return nil, nil, err
	}
	tagMap := map[string][]string{}
	if viewerUUID != "" && len(items) > 0 {
		ids := make([]string, len(items))
		for i, item := range items {
			ids[i] = item.UUID
		}
		if loaded, err := r.LoadUserTagsForExpressions(ctx, viewerUUID, ids); err == nil {
			tagMap = loaded
		}
	}
	return items, tagMap, nil
}

// LoadGraphOverviewForTool 读取单张引文图的元数据、问题、高被引核心观点与活跃作者摘要。
func (r *Repository) LoadGraphOverviewForTool(ctx context.Context, graphUUID string) (app.GraphOverviewSnapshot, error) {
	meta, err := r.FindGraphMeta(ctx, graphUUID)
	if err != nil {
		return app.GraphOverviewSnapshot{}, err
	}
	var probRows []model.GraphProblem
	if err := r.db.WithContext(ctx).
		Where("graph_uuid = ?", graphUUID).
		Order("answer_count DESC, last_activity_at DESC").
		Limit(10).
		Find(&probRows).Error; err != nil {
		return app.GraphOverviewSnapshot{}, err
	}
	problems := make([]app.GraphOverviewProblem, 0, len(probRows))
	for _, p := range probRows {
		problems = append(problems, app.GraphOverviewProblem{
			UUID:        p.UUID,
			Kind:        p.Kind,
			Title:       p.Title,
			RuleExcerpt: excerptText(p.RuleText, 120),
			AnswerCount: p.AnswerCount,
		})
	}
	topExprs, _, err := r.ListByGraph(ctx, "", graphUUID, "", "", "", false, "citations", 0, 6)
	if err != nil {
		return app.GraphOverviewSnapshot{}, err
	}
	var authorUUIDs []string
	if err := r.db.WithContext(ctx).
		Table("expressions").
		Select("DISTINCT author_uuid").
		Where("graph_uuid = ? AND deleted_at IS NULL", graphUUID).
		Limit(8).
		Pluck("author_uuid", &authorUUIDs).Error; err != nil {
		return app.GraphOverviewSnapshot{}, err
	}
	authorMap, err := r.loadAuthors(ctx, authorUUIDs)
	if err != nil {
		return app.GraphOverviewSnapshot{}, err
	}
	authors := make([]app.AuthorSummary, 0, len(authorUUIDs))
	for _, uid := range authorUUIDs {
		if a := authorMap[uid]; a != nil {
			authors = append(authors, *a)
		}
	}
	return app.GraphOverviewSnapshot{
		Graph:          meta,
		Problems:       problems,
		TopExpressions: topExprs,
		ActiveAuthors:  authors,
	}, nil
}

// FindPublicUserProfile 按 UUID 或公开昵称读取用户公开主页与近期公开观点，绝不返回私密字段。
func (r *Repository) FindPublicUserProfile(ctx context.Context, userUUID, userName string) (app.PublicUserSnapshot, error) {
	var user model.User
	var err error
	if id.Valid(userUUID) {
		err = r.db.WithContext(ctx).Where("uuid = ? AND disabled_at IS NULL", userUUID).First(&user).Error
	} else if trimmed := strings.TrimSpace(userName); trimmed != "" {
		err = r.db.WithContext(ctx).Where("name = ? AND disabled_at IS NULL", trimmed).First(&user).Error
		if errors.Is(err, gorm.ErrRecordNotFound) {
			like := "%" + escapeLike(trimmed) + "%"
			err = r.db.WithContext(ctx).Where("name LIKE ? ESCAPE '\\\\' AND disabled_at IS NULL", like).Order("id ASC").First(&user).Error
		}
	} else {
		return app.PublicUserSnapshot{}, fault.New(fault.Invalid, "请提供作者标识或昵称")
	}
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return app.PublicUserSnapshot{}, fault.New(fault.NotFound, "作者不存在")
		}
		return app.PublicUserSnapshot{}, err
	}
	recent, _, err := r.ListByAuthor(ctx, user.UUID, "", "latest", 0, 5)
	if err != nil {
		return app.PublicUserSnapshot{}, err
	}
	return app.PublicUserSnapshot{
		UUID:              user.UUID,
		Name:              user.Name,
		Bio:               user.BiographyMarkdown,
		RecentExpressions: recent,
	}, nil
}

// FindCommonGround 汇总当前作者与目标作者的公开交集：共同活跃图、历史互相引用、共同回答过的问题。
func (r *Repository) FindCommonGround(ctx context.Context, viewerUUID, targetUserUUID string) (app.CommonGroundSnapshot, error) {
	out := app.CommonGroundSnapshot{
		SharedGraphs:    []app.SharedGraphSummary{},
		MutualCitations: []app.MutualCitationSummary{},
		SharedProblems:  []app.SharedProblemSummary{},
	}
	if !id.Valid(viewerUUID) || !id.Valid(targetUserUUID) || viewerUUID == targetUserUUID {
		return out, nil
	}

	type graphRow struct {
		UUID  string `gorm:"column:uuid"`
		Title string `gorm:"column:title"`
	}
	var sharedGraphs []graphRow
	if err := r.db.WithContext(ctx).
		Table("graphs AS g").
		Select("g.uuid, g.title").
		Where("g.deleted_at IS NULL").
		Where("EXISTS (SELECT 1 FROM expressions AS e1 WHERE e1.graph_uuid = g.uuid AND e1.author_uuid = ? AND e1.deleted_at IS NULL)", viewerUUID).
		Where("EXISTS (SELECT 1 FROM expressions AS e2 WHERE e2.graph_uuid = g.uuid AND e2.author_uuid = ? AND e2.deleted_at IS NULL)", targetUserUUID).
		Order("g.updated_at DESC").
		Limit(6).
		Scan(&sharedGraphs).Error; err != nil {
		return out, err
	}
	for _, g := range sharedGraphs {
		out.SharedGraphs = append(out.SharedGraphs, app.SharedGraphSummary{GraphUUID: g.UUID, GraphTitle: g.Title})
	}

	type citeRow struct {
		SourceAuthorUUID string `gorm:"column:source_author_uuid"`
		SourceTitle      string `gorm:"column:source_title"`
		TargetTitle      string `gorm:"column:target_title"`
		Stance           string `gorm:"column:stance"`
		Opinion          string `gorm:"column:opinion"`
	}
	var mutual []citeRow
	if err := r.db.WithContext(ctx).
		Table("expression_citations AS ec").
		Select("se.author_uuid AS source_author_uuid, se.title AS source_title, te.title AS target_title, ec.stance, ec.opinion").
		Joins("INNER JOIN expressions AS se ON se.uuid = ec.source_expression_uuid AND se.deleted_at IS NULL").
		Joins("INNER JOIN expressions AS te ON te.uuid = ec.target_expression_uuid AND te.deleted_at IS NULL").
		Where("(se.author_uuid = ? AND te.author_uuid = ?) OR (se.author_uuid = ? AND te.author_uuid = ?)",
			viewerUUID, targetUserUUID, targetUserUUID, viewerUUID).
		Order("ec.created_at DESC").
		Limit(6).
		Scan(&mutual).Error; err != nil {
		return out, err
	}
	for _, m := range mutual {
		dir := "you_cited_them"
		if m.SourceAuthorUUID == viewerUUID {
			dir = "they_cited_you"
		}
		out.MutualCitations = append(out.MutualCitations, app.MutualCitationSummary{
			Direction:   dir,
			SourceTitle: m.SourceTitle,
			TargetTitle: m.TargetTitle,
			Stance:      m.Stance,
			Opinion:     excerptText(m.Opinion, 100),
		})
	}

	type probRow struct {
		ProblemUUID  string `gorm:"column:problem_uuid"`
		GraphTitle   string `gorm:"column:graph_title"`
		ProblemTitle string `gorm:"column:problem_title"`
	}
	var sharedProbs []probRow
	if err := r.db.WithContext(ctx).
		Table("graph_problems AS p").
		Select("p.uuid AS problem_uuid, g.title AS graph_title, p.title AS problem_title").
		Joins("INNER JOIN graphs AS g ON g.uuid = p.graph_uuid AND g.deleted_at IS NULL").
		Where("EXISTS (SELECT 1 FROM problem_answers AS pa1 WHERE pa1.problem_uuid = p.uuid AND pa1.author_uuid = ? AND pa1.review_status = 'accepted')", viewerUUID).
		Where("EXISTS (SELECT 1 FROM problem_answers AS pa2 WHERE pa2.problem_uuid = p.uuid AND pa2.author_uuid = ? AND pa2.review_status = 'accepted')", targetUserUUID).
		Order("p.last_activity_at DESC").
		Limit(5).
		Scan(&sharedProbs).Error; err != nil {
		return out, err
	}
	for _, p := range sharedProbs {
		out.SharedProblems = append(out.SharedProblems, app.SharedProblemSummary{
			ProblemUUID:  p.ProblemUUID,
			GraphTitle:   p.GraphTitle,
			ProblemTitle: p.ProblemTitle,
		})
	}
	return out, nil
}

func excerptText(s string, maxRunes int) string {
	trimmed := strings.TrimSpace(s)
	if utf8.RuneCountInString(trimmed) <= maxRunes {
		return trimmed
	}
	return string([]rune(trimmed)[:maxRunes]) + "…"
}
