package catalogue

import (
	"context"
	"strconv"
	"strings"

	"github.com/singaurora/exec-graph/backend/internal/shared/constants"
	"github.com/singaurora/exec-graph/backend/internal/shared/fault"
	"gorm.io/gorm"
)

func resourceRows(q *gorm.DB, offset, limit int) ([]string, int, error) {
	var total int64
	if err := q.Count(&total).Error; err != nil {
		return nil, 0, err
	}
	rows, err := q.Select("n.uuid").Group("n.uuid").Order("MAX(n.created_at) DESC, n.uuid DESC").Offset(offset).Limit(limit).Rows()
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()
	ids := make([]string, 0, limit)
	for rows.Next() {
		var id string
		if err := rows.Scan(&id); err != nil {
			return nil, 0, err
		}
		if id != "" {
			ids = append(ids, id)
		}
	}
	return ids, int(total), rows.Err()
}

// ProfileHighlightNodeIDs 按个人保存的精选顺序返回全部有效的精选表达节点 UUID，不受分页上限截断。
func (r *Repository) ProfileHighlightNodeIDs(ctx context.Context, userUUID string) ([]string, error) {
	rows, err := r.db.WithContext(ctx).Table("profile_highlights AS h").
		Select("h.node_uuid").
		Joins("JOIN action_nodes n ON n.uuid = h.node_uuid").
		Joins("JOIN graphs g ON g.uuid = n.graph_uuid AND g.deleted_at IS NULL").
		Joins("JOIN action_document_states s ON s.node_uuid = n.uuid AND s.kind = 'expression'").
		Joins("JOIN action_document_versions v ON v.uuid = s.effective_version_uuid").
		Joins("LEFT JOIN action_document_versions lv ON lv.uuid = s.local_version_uuid").
		Where("h.user_uuid = ? AND v.mode = ? AND v.actor_uuid = h.user_uuid AND (n.author_uuid = h.user_uuid OR lv.actor_uuid = h.user_uuid) AND TRIM(v.markdown) <> ''", userUUID, "update").
		Order("h.position ASC").
		Limit(constants.HighlightLimit).
		Rows()
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	ids := make([]string, 0, constants.HighlightLimit)
	for rows.Next() {
		var id string
		if err := rows.Scan(&id); err != nil {
			return nil, err
		}
		if id != "" {
			ids = append(ids, id)
		}
	}
	return ids, rows.Err()
}

// ProfileResourceNodeIDs 按资源选出个人主页当前页的种子节点，表达支持多词关键词筛选。
func (r *Repository) ProfileResourceNodeIDs(ctx context.Context, userUUID, resource, keyword string, offset, limit int) ([]string, int, error) {
	db := r.db.WithContext(ctx)
	switch resource {
	case "action":
		q := db.Table("action_nodes AS n").Joins("JOIN graphs g ON g.uuid = n.graph_uuid AND g.deleted_at IS NULL").Where("n.author_uuid = ?", userUUID)
		return resourceRows(q, offset, limit)
	case "expression":
		q := db.Table("action_nodes AS n").
			Joins("JOIN graphs g ON g.uuid = n.graph_uuid AND g.deleted_at IS NULL").
			Joins("JOIN action_document_states s ON s.node_uuid = n.uuid AND s.kind = 'expression'").
			Joins("JOIN action_document_versions v ON v.uuid = s.effective_version_uuid").
			Where("n.author_uuid = ? AND TRIM(v.markdown) <> ''", userUUID)
		for _, term := range splitSearchTerms(keyword) {
			like := "%" + escapeLike(term) + "%"
			trimmedNum := strings.TrimPrefix(term, "#")
			if num, err := strconv.Atoi(trimmedNum); err == nil && num > 0 {
				q = q.Where("(n.expression_title LIKE ? OR v.markdown LIKE ? OR g.title LIKE ? OR n.number = ?)", like, like, like, num)
			} else {
				q = q.Where("(n.expression_title LIKE ? OR v.markdown LIKE ? OR g.title LIKE ?)", like, like, like)
			}
		}
		return resourceRows(q, offset, limit)
	default:
		return nil, 0, fault.New(fault.Invalid, "个人主页资源类型不合法")
	}
}

// FollowingResourceNodeIDs 按资源选出关注页当前页的种子节点。
func (r *Repository) FollowingResourceNodeIDs(ctx context.Context, userUUID, resource string, offset, limit int) ([]string, int, error) {
	db := r.db.WithContext(ctx)
	switch resource {
	case "expression":
		q := db.Table("action_nodes AS n").
			Joins("JOIN graphs g ON g.uuid = n.graph_uuid AND g.deleted_at IS NULL").
			Joins("JOIN notifications a ON a.node_uuid = n.uuid AND a.type = 'problem_answer_accepted' AND a.recipient_uuid = ?", userUUID).
			Joins("JOIN action_document_states s ON s.node_uuid = n.uuid AND s.kind = 'expression'").
			Joins("JOIN action_document_versions v ON v.uuid = s.effective_version_uuid").
			Where("TRIM(v.markdown) <> ''")
		var total int64
		if err := q.Count(&total).Error; err != nil {
			return nil, 0, err
		}
		var ids []string
		err := q.Order("a.created_at DESC, a.id DESC").Offset(offset).Limit(limit).Pluck("n.uuid", &ids).Error
		return ids, int(total), err
	default:
		return nil, 0, fault.New(fault.Invalid, "关注资源类型不合法")
	}
}

// FollowingCitationTargetIDs 选出被关注用户新建引用所指向的 Paper。
func (r *Repository) FollowingCitationTargetIDs(ctx context.Context, userUUID string, offset, limit int) ([]string, int, error) {
	return r.citationTargetIDs(ctx, func(q *gorm.DB) *gorm.DB {
		return q.Where("target.author_uuid IN (SELECT followed_user_uuid FROM user_follows WHERE follower_uuid = ?)", userUUID)
	}, offset, limit)
}

// ProfileCitationTargetIDs 选出指定用户发起的和收到的引用所对应的 Paper。
func (r *Repository) ProfileCitationTargetIDs(ctx context.Context, userUUID string, offset, limit int) ([]string, int, error) {
	return r.citationTargetIDs(ctx, func(q *gorm.DB) *gorm.DB {
		return q.Joins("JOIN action_nodes AS source ON source.uuid = r.source_node_uuid").
			Joins("JOIN graphs sg ON sg.uuid = source.graph_uuid AND sg.deleted_at IS NULL").
			Where("(target.author_uuid = ? OR source.author_uuid = ?)", userUUID, userUUID)
	}, offset, limit)
}

func (r *Repository) citationTargetIDs(ctx context.Context, scope func(*gorm.DB) *gorm.DB, offset, limit int) ([]string, int, error) {
	q := r.db.WithContext(ctx).Table("action_references AS r").
		Joins("JOIN action_nodes AS target ON target.uuid = r.target_node_uuid").
		Joins("JOIN graphs g ON g.uuid = r.graph_uuid AND g.deleted_at IS NULL").
		Where("r.kind = 'citation'")
	if scope != nil {
		q = scope(q)
	}
	var total int64
	if err := q.Distinct("r.target_node_uuid").Count(&total).Error; err != nil {
		return nil, 0, err
	}
	rows, err := q.Select("target.uuid").Group("target.uuid").Order("MAX(r.created_at) DESC, target.uuid DESC").Offset(offset).Limit(limit).Rows()
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()
	ids := make([]string, 0, limit)
	for rows.Next() {
		var value string
		if err := rows.Scan(&value); err != nil {
			return nil, 0, err
		}
		if value != "" {
			ids = append(ids, value)
		}
	}
	return ids, int(total), rows.Err()
}
