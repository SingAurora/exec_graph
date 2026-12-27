// Package personalaction 实现个人行动库的 MySQL/GORM 持久化仓储。
package personalaction

import (
	"context"
	"errors"
	"net/url"
	"strings"
	"time"

	app "github.com/singaurora/exec-graph/backend/internal/application/personalaction"
	"github.com/singaurora/exec-graph/backend/internal/infrastructure/persistence/model"
	skillpersist "github.com/singaurora/exec-graph/backend/internal/infrastructure/persistence/skill"
	"github.com/singaurora/exec-graph/backend/internal/shared/fault"
	"github.com/singaurora/exec-graph/backend/internal/shared/id"
	"github.com/singaurora/exec-graph/backend/internal/shared/timezone"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

// Repository 持有 GORM 数据库句柄。
type Repository struct {
	db *gorm.DB
}

// New 创建个人行动库仓储。
func New(db *gorm.DB) *Repository {
	return &Repository{db: db}
}

// Create 在事务内写入个人行动记录、图片附件与关联 Skill，并校验站内资产归属。
func (r *Repository) Create(ctx context.Context, record app.Record, images []app.ImageInput, skills []app.UsedSkillInput) (app.Record, error) {
	err := r.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		row := model.PersonalAction{
			UUID:       record.UUID,
			AuthorUUID: record.AuthorUUID,
			Title:      record.Title,
			Markdown:   record.Markdown,
			Version:    1,
			CreatedAt:  record.CreatedAt,
			UpdatedAt:  record.UpdatedAt,
		}
		if err := tx.Create(&row).Error; err != nil {
			return err
		}
		if err := replaceImages(tx, record.UUID, record.AuthorUUID, images); err != nil {
			return err
		}
		return replaceSkills(tx, record.UUID, record.AuthorUUID, skills)
	})
	if err != nil {
		return app.Record{}, err
	}
	return r.FindByUUID(ctx, record.UUID)
}

// Update 在事务内校验归属与版本号，更新行动内容并替换图片附件（传入非 nil skills 时同步更新关联 Skill）。
func (r *Repository) Update(ctx context.Context, actionUUID, authorUUID, title, markdown string, expectedVersion uint32, images []app.ImageInput, skills []app.UsedSkillInput) (app.Record, error) {
	now := timezone.InChina(time.Now())
	err := r.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		var row model.PersonalAction
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).
			Where("uuid = ? AND deleted_at IS NULL", actionUUID).
			First(&row).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return fault.New(fault.NotFound, "行动不存在")
			}
			return err
		}
		if row.AuthorUUID != authorUUID {
			return fault.New(fault.Forbidden, "只能修改自己的行动")
		}
		if row.Version != expectedVersion {
			return fault.New(fault.Conflict, "行动已更新，请刷新后重试")
		}
		if err := tx.Model(&model.PersonalAction{}).
			Where("id = ?", row.ID).
			Updates(map[string]any{
				"title":      title,
				"markdown":   markdown,
				"version":    row.Version + 1,
				"updated_at": now,
			}).Error; err != nil {
			return err
		}
		if err := replaceImages(tx, actionUUID, authorUUID, images); err != nil {
			return err
		}
		if skills != nil {
			return replaceSkills(tx, actionUUID, authorUUID, skills)
		}
		return nil
	})
	if err != nil {
		return app.Record{}, err
	}
	return r.FindByUUID(ctx, actionUUID)
}

// SoftDelete 逻辑删除作者本人的行动，不触碰已发布表达。
func (r *Repository) SoftDelete(ctx context.Context, actionUUID, authorUUID string) error {
	now := timezone.InChina(time.Now())
	return r.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		var row model.PersonalAction
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).
			Where("uuid = ? AND deleted_at IS NULL", actionUUID).
			First(&row).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return fault.New(fault.NotFound, "行动不存在")
			}
			return err
		}
		if row.AuthorUUID != authorUUID {
			return fault.New(fault.Forbidden, "只能删除自己的行动")
		}
		return tx.Model(&model.PersonalAction{}).Where("id = ?", row.ID).Update("deleted_at", now).Error
	})
}

// FindByUUID 读取单条未删除行动并装配作者、图片及被表达引用计数（兼容 UUID 与短编号 A<id>）。
func (r *Repository) FindByUUID(ctx context.Context, actionUUID string) (app.Record, error) {
	var row model.PersonalAction
	query := r.db.WithContext(ctx).Where("deleted_at IS NULL")
	if num, ok := id.ParseCode('A', actionUUID); ok {
		query = query.Where("id = ?", num)
	} else {
		query = query.Where("uuid = ?", actionUUID)
	}
	if err := query.First(&row).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return app.Record{}, fault.New(fault.NotFound, "行动不存在")
		}
		return app.Record{}, err
	}
	records, err := r.hydrate(ctx, []model.PersonalAction{row})
	if err != nil || len(records) == 0 {
		return app.Record{}, err
	}
	return records[0], nil
}

// ListByAuthor 分页读取指定用户的公开行动库，支持短编号精确命中、多词关键词过滤与排序。
func (r *Repository) ListByAuthor(ctx context.Context, authorUUID, keyword, sort string, offset, limit int) ([]app.Record, int64, error) {
	base := r.db.WithContext(ctx).Model(&model.PersonalAction{}).
		Where("author_uuid = ? AND deleted_at IS NULL", authorUUID)
	codeID, isCode := id.ParseCode('A', keyword)
	terms := searchTerms(keyword)
	if isCode {
		like := "%" + escapeLike(keyword) + "%"
		base = base.Where("(id = ? OR title LIKE ? ESCAPE '\\\\' OR markdown LIKE ? ESCAPE '\\\\')", codeID, like, like)
	} else {
		for _, term := range terms {
			like := "%" + escapeLike(term) + "%"
			base = base.Where("(title LIKE ? ESCAPE '\\\\' OR markdown LIKE ? ESCAPE '\\\\')", like, like)
		}
	}
	var total int64
	if err := base.Count(&total).Error; err != nil {
		return nil, 0, err
	}
	if total == 0 {
		return []app.Record{}, 0, nil
	}
	query := base
	if len(terms) > 0 {
		firstLike := "%" + escapeLike(terms[0]) + "%"
		query = query.Order(clause.Expr{SQL: "CASE WHEN title LIKE ? ESCAPE '\\\\' THEN 0 ELSE 1 END ASC", Vars: []any{firstLike}})
	}
	switch sort {
	case app.SortSupports:
		query = query.Order("(SELECT COUNT(*) FROM expression_actions AS ea INNER JOIN expressions AS e ON e.uuid = ea.expression_uuid AND e.deleted_at IS NULL INNER JOIN graphs AS g ON g.uuid = e.graph_uuid AND g.deleted_at IS NULL WHERE ea.action_uuid = actions.uuid) DESC, created_at DESC, id DESC")
	default:
		query = query.Order("created_at DESC, id DESC")
	}
	var rows []model.PersonalAction
	if err := query.Offset(offset).Limit(limit).Find(&rows).Error; err != nil {
		return nil, 0, err
	}
	records, err := r.hydrate(ctx, rows)
	return records, total, err
}

// ListLinkedExpressions 读取将该行动作为依据的未删除公开表达摘要。
func (r *Repository) ListLinkedExpressions(ctx context.Context, actionUUID string) ([]app.LinkedExpressionSummary, error) {
	type linkedRow struct {
		UUID       string    `gorm:"column:uuid"`
		GraphUUID  string    `gorm:"column:graph_uuid"`
		GraphTitle string    `gorm:"column:graph_title"`
		Title      string    `gorm:"column:title"`
		CreatedAt  time.Time `gorm:"column:created_at"`
	}
	var rows []linkedRow
	err := r.db.WithContext(ctx).
		Table("expression_actions AS ea").
		Select("e.uuid, e.graph_uuid, g.title AS graph_title, e.title, e.created_at").
		Joins("INNER JOIN expressions AS e ON e.uuid = ea.expression_uuid AND e.deleted_at IS NULL").
		Joins("INNER JOIN graphs AS g ON g.uuid = e.graph_uuid AND g.deleted_at IS NULL").
		Where("ea.action_uuid = ?", actionUUID).
		Order("e.created_at DESC, e.id DESC").
		Scan(&rows).Error
	if err != nil {
		return nil, err
	}
	out := make([]app.LinkedExpressionSummary, 0, len(rows))
	for _, row := range rows {
		out = append(out, app.LinkedExpressionSummary{
			UUID:       row.UUID,
			GraphUUID:  row.GraphUUID,
			GraphTitle: row.GraphTitle,
			Title:      row.Title,
			CreatedAt:  timezone.InChina(row.CreatedAt).Format(time.RFC3339),
		})
	}
	return out, nil
}

func (r *Repository) hydrate(ctx context.Context, rows []model.PersonalAction) ([]app.Record, error) {
	if len(rows) == 0 {
		return []app.Record{}, nil
	}
	actionIDs := make([]string, 0, len(rows))
	authorSet := map[string]struct{}{}
	for _, row := range rows {
		actionIDs = append(actionIDs, row.UUID)
		authorSet[row.AuthorUUID] = struct{}{}
	}
	authorIDs := make([]string, 0, len(authorSet))
	for id := range authorSet {
		authorIDs = append(authorIDs, id)
	}
	var users []model.User
	if err := r.db.WithContext(ctx).Where("uuid IN ?", authorIDs).Find(&users).Error; err != nil {
		return nil, err
	}
	userMap := make(map[string]*app.AuthorSummary, len(users))
	for _, u := range users {
		avatar := ""
		if u.AvatarAssetUUID != nil && *u.AvatarAssetUUID != "" {
			avatar = mediaURL(*u.AvatarAssetUUID)
		}
		userMap[u.UUID] = &app.AuthorSummary{UUID: u.UUID, Name: u.Name, Avatar: avatar}
	}
	var imgs []model.PersonalActionImage
	if err := r.db.WithContext(ctx).Where("action_uuid IN ?", actionIDs).Order("position ASC").Find(&imgs).Error; err != nil {
		return nil, err
	}
	imgMap := make(map[string][]app.ImageView, len(actionIDs))
	for _, img := range imgs {
		view := app.ImageView{Alt: img.AltText}
		if img.AssetUUID != nil && *img.AssetUUID != "" {
			view.AssetUUID = *img.AssetUUID
			view.URL = mediaURL(*img.AssetUUID)
		} else if img.ExternalURL != nil {
			view.URL = *img.ExternalURL
		}
		imgMap[img.ActionUUID] = append(imgMap[img.ActionUUID], view)
	}
	type countRow struct {
		ActionUUID string `gorm:"column:action_uuid"`
		Total      int    `gorm:"column:total"`
	}
	var counts []countRow
	if err := r.db.WithContext(ctx).
		Table("expression_actions AS ea").
		Select("ea.action_uuid, COUNT(*) AS total").
		Joins("INNER JOIN expressions AS e ON e.uuid = ea.expression_uuid AND e.deleted_at IS NULL").
		Joins("INNER JOIN graphs AS g ON g.uuid = e.graph_uuid AND g.deleted_at IS NULL").
		Where("ea.action_uuid IN ?", actionIDs).
		Group("ea.action_uuid").
		Scan(&counts).Error; err != nil {
		return nil, err
	}
	countMap := make(map[string]int, len(counts))
	for _, c := range counts {
		countMap[c.ActionUUID] = c.Total
	}
	type skillRow struct {
		ActionUUID    string     `gorm:"column:action_uuid"`
		SkillUUID     string     `gorm:"column:skill_uuid"`
		FallbackName  string     `gorm:"column:fallback_name"`
		LiveName      *string    `gorm:"column:live_name"`
		LiveSummary   *string    `gorm:"column:live_summary"`
		LiveDeletedAt *time.Time `gorm:"column:live_deleted_at"`
	}
	var skillRows []skillRow
	if err := r.db.WithContext(ctx).
		Table("action_skills AS s").
		Select("s.action_uuid, s.skill_uuid, s.skill_name AS fallback_name, u.name AS live_name, u.summary AS live_summary, u.deleted_at AS live_deleted_at").
		Joins("LEFT JOIN user_skills AS u ON u.uuid = s.skill_uuid").
		Where("s.action_uuid IN ?", actionIDs).
		Order("s.position ASC, s.id ASC").
		Scan(&skillRows).Error; err != nil {
		return nil, err
	}
	skillMap := make(map[string][]app.SkillRefView, len(actionIDs))
	for _, sr := range skillRows {
		removed := sr.LiveName == nil || sr.LiveDeletedAt != nil
		name := sr.FallbackName
		summary := ""
		if !removed {
			name = *sr.LiveName
			if sr.LiveSummary != nil {
				summary = *sr.LiveSummary
			}
		}
		skillMap[sr.ActionUUID] = append(skillMap[sr.ActionUUID], app.SkillRefView{
			SkillUUID: sr.SkillUUID,
			Name:      name,
			Summary:   summary,
			Removed:   removed,
		})
	}
	out := make([]app.Record, 0, len(rows))
	for _, row := range rows {
		out = append(out, app.Record{
			UUID:            row.UUID,
			Code:            id.FormatCode('A', row.ID),
			AuthorUUID:      row.AuthorUUID,
			Author:          userMap[row.AuthorUUID],
			Title:           row.Title,
			Markdown:        row.Markdown,
			Images:          imgMap[row.UUID],
			Skills:          skillMap[row.UUID],
			ExpressionCount: countMap[row.UUID],
			Version:         row.Version,
			CreatedAt:       row.CreatedAt,
			UpdatedAt:       row.UpdatedAt,
		})
	}
	return out, nil
}

func replaceSkills(tx *gorm.DB, actionUUID, authorUUID string, skills []app.UsedSkillInput) error {
	if err := tx.Where("action_uuid = ?", actionUUID).Delete(&model.ActionSkill{}).Error; err != nil {
		return err
	}
	if len(skills) == 0 {
		return nil
	}
	now := timezone.InChina(time.Now())
	links := make([]model.ActionSkill, 0, len(skills))
	for i, item := range skills {
		saved, err := skillpersist.UpsertTx(tx, authorUUID, item.Name, item.Summary, item.Content)
		if err != nil {
			return err
		}
		links = append(links, model.ActionSkill{
			ActionUUID: actionUUID,
			SkillUUID:  saved.UUID,
			SkillName:  saved.Name,
			Position:   uint16(i + 1),
			CreatedAt:  now,
		})
	}
	return tx.Create(&links).Error
}

func replaceImages(tx *gorm.DB, actionUUID, authorUUID string, images []app.ImageInput) error {
	if err := tx.Where("action_uuid = ?", actionUUID).Delete(&model.PersonalActionImage{}).Error; err != nil {
		return err
	}
	if len(images) == 0 {
		return nil
	}
	var assetIDs []string
	for _, img := range images {
		if img.AssetUUID != "" {
			assetIDs = append(assetIDs, img.AssetUUID)
		}
	}
	if len(assetIDs) > 0 {
		var assets []model.MediaAsset
		if err := tx.Where("uuid IN ? AND owner_uuid = ? AND status = 'ready' AND deleted_at IS NULL", assetIDs, authorUUID).Find(&assets).Error; err != nil {
			return err
		}
		found := make(map[string]struct{}, len(assets))
		for _, a := range assets {
			found[a.UUID] = struct{}{}
		}
		for _, id := range assetIDs {
			if _, ok := found[id]; !ok {
				return fault.New(fault.Forbidden, "只能使用本人上传的图片")
			}
		}
		if err := tx.Model(&model.MediaAsset{}).
			Where("uuid IN ? AND owner_uuid = ? AND deleted_at IS NULL", assetIDs, authorUUID).
			Updates(map[string]any{
				"attached_type": "action",
				"attached_uuid": actionUUID,
			}).Error; err != nil {
			return err
		}
	}
	rows := make([]model.PersonalActionImage, 0, len(images))
	for i, img := range images {
		row := model.PersonalActionImage{ActionUUID: actionUUID, Position: uint16(i + 1), AltText: img.AltText}
		if img.AssetUUID != "" {
			v := img.AssetUUID
			row.AssetUUID = &v
		} else {
			v := img.ExternalURL
			row.ExternalURL = &v
		}
		rows = append(rows, row)
	}
	return tx.Create(&rows).Error
}

func mediaURL(assetUUID string) string {
	return "/api/commands/media/file?assetUuid=" + url.QueryEscape(assetUUID)
}

func searchTerms(raw string) []string {
	fields := strings.Fields(strings.ToLower(strings.TrimSpace(raw)))
	if len(fields) == 0 {
		return nil
	}
	seen := make(map[string]struct{}, len(fields))
	terms := make([]string, 0, len(fields))
	for _, f := range fields {
		if _, ok := seen[f]; ok {
			continue
		}
		seen[f] = struct{}{}
		terms = append(terms, f)
		if len(terms) >= 8 {
			break
		}
	}
	return terms
}

func escapeLike(value string) string {
	r := strings.NewReplacer(`\`, `\\`, `%`, `\%`, `_`, `\_`)
	return r.Replace(value)
}
