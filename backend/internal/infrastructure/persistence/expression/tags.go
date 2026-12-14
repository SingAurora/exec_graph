package expression

import (
	"context"
	"strings"
	"time"

	app "github.com/singaurora/exec-graph/backend/internal/application/expression"
	"github.com/singaurora/exec-graph/backend/internal/infrastructure/persistence/model"
	"github.com/singaurora/exec-graph/backend/internal/shared/timezone"
	"gorm.io/gorm"
)

// ReplaceUserTags 在事务中全量替换当前用户对指定观点的私有标签集合。
func (r *Repository) ReplaceUserTags(ctx context.Context, userUUID, graphUUID, expressionUUID string, tags []string) ([]string, error) {
	err := r.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := tx.Where("user_uuid = ? AND expression_uuid = ?", userUUID, expressionUUID).Delete(&model.ExpressionTag{}).Error; err != nil {
			return err
		}
		if len(tags) == 0 {
			return nil
		}
		now := timezone.InChina(time.Now())
		rows := make([]model.ExpressionTag, 0, len(tags))
		for i, tag := range tags {
			rows = append(rows, model.ExpressionTag{
				UserUUID:       userUUID,
				GraphUUID:      graphUUID,
				ExpressionUUID: expressionUUID,
				Tag:            tag,
				CreatedAt:      now.Add(time.Duration(i) * time.Microsecond),
			})
		}
		return tx.Create(&rows).Error
	})
	if err != nil {
		return nil, err
	}
	out := make([]string, len(tags))
	copy(out, tags)
	return out, nil
}

// LoadUserTagsForExpressions 批量读取指定用户对一批观点的私有标签映射。
func (r *Repository) LoadUserTagsForExpressions(ctx context.Context, userUUID string, expressionUUIDs []string) (map[string][]string, error) {
	if strings.TrimSpace(userUUID) == "" || len(expressionUUIDs) == 0 {
		return map[string][]string{}, nil
	}
	var rows []model.ExpressionTag
	if err := r.db.WithContext(ctx).
		Where("user_uuid = ? AND expression_uuid IN ?", userUUID, expressionUUIDs).
		Order("id ASC").
		Find(&rows).Error; err != nil {
		return nil, err
	}
	out := make(map[string][]string, len(expressionUUIDs))
	for _, row := range rows {
		out[row.ExpressionUUID] = append(out[row.ExpressionUUID], row.Tag)
	}
	return out, nil
}

// ListUserTags 读取当前用户在指定引文图（或全局）内用过的标签统计，同时返回账号全局按最近使用排序的去重标签建议列表。
func (r *Repository) ListUserTags(ctx context.Context, userUUID, graphUUID string) ([]app.TagSummaryView, []string, error) {
	type countRow struct {
		Tag   string `gorm:"column:tag"`
		Count int64  `gorm:"column:cnt"`
	}
	q := r.db.WithContext(ctx).
		Table("user_expression_tags AS uet").
		Select("uet.tag AS tag, COUNT(*) AS cnt").
		Joins("INNER JOIN expressions AS e ON e.uuid = uet.expression_uuid AND e.deleted_at IS NULL").
		Joins("INNER JOIN graphs AS g ON g.uuid = uet.graph_uuid AND g.deleted_at IS NULL").
		Where("uet.user_uuid = ?", userUUID)
	if graphUUID != "" {
		q = q.Where("uet.graph_uuid = ?", graphUUID)
	}
	var counts []countRow
	if err := q.Group("uet.tag").Order("cnt DESC, MAX(uet.created_at) DESC").Limit(50).Scan(&counts).Error; err != nil {
		return nil, nil, err
	}
	items := make([]app.TagSummaryView, 0, len(counts))
	for _, row := range counts {
		items = append(items, app.TagSummaryView{Tag: row.Tag, Count: row.Count})
	}

	type recentRow struct {
		Tag string `gorm:"column:tag"`
	}
	var recents []recentRow
	if err := r.db.WithContext(ctx).
		Table("user_expression_tags AS uet").
		Select("uet.tag AS tag").
		Joins("INNER JOIN expressions AS e ON e.uuid = uet.expression_uuid AND e.deleted_at IS NULL").
		Where("uet.user_uuid = ?", userUUID).
		Group("uet.tag").
		Order("MAX(uet.created_at) DESC").
		Limit(50).
		Scan(&recents).Error; err != nil {
		return nil, nil, err
	}
	allTags := make([]string, 0, len(recents))
	for _, row := range recents {
		allTags = append(allTags, row.Tag)
	}
	return items, allTags, nil
}
