package catalogue

import (
	"context"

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

// ProfileResourceNodeIDs 按资源选出个人主页当前页的种子节点。
func (r *Repository) ProfileResourceNodeIDs(ctx context.Context, userUUID, resource string, offset, limit int) ([]string, int, error) {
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
		return resourceRows(q, offset, limit)
	default:
		return nil, 0, fault.New(fault.Invalid, "个人主页资源类型不合法")
	}
}

// FollowingResourceNodeIDs 按资源选出关注页当前页的种子节点。
func (r *Repository) FollowingResourceNodeIDs(ctx context.Context, userUUID, resource string, offset, limit int) ([]string, int, error) {
	db := r.db.WithContext(ctx)
	scope := func(q *gorm.DB) *gorm.DB {
		return q.Where("n.graph_uuid IN (SELECT graph_uuid FROM graph_follows WHERE user_uuid = ?)", userUUID)
	}
	switch resource {
	case "expression":
		q := db.Table("action_nodes AS n").
			Joins("JOIN graphs g ON g.uuid = n.graph_uuid AND g.deleted_at IS NULL").
			Joins("JOIN action_document_states s ON s.node_uuid = n.uuid AND s.kind = 'expression'").
			Joins("JOIN action_document_versions v ON v.uuid = s.effective_version_uuid").
			Where("TRIM(v.markdown) <> ''")
		q = scope(q)
		return resourceRows(q, offset, limit)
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

// FeedCitationTargetIDs 选出全站引用流当前页的 Paper，支持观点、源表达标题、引用快照关键词与态度过滤。
func (r *Repository) FeedCitationTargetIDs(ctx context.Context, keyword, stance string, offset, limit int) ([]string, int, error) {
	terms := splitSearchTerms(keyword)
	return r.citationTargetIDs(ctx, func(q *gorm.DB) *gorm.DB {
		if stance != "" {
			q = q.Where("r.stance = ?", stance)
		}
		if len(terms) > 0 {
			q = q.Joins("JOIN action_nodes AS source ON source.uuid = r.source_node_uuid").
				Joins("LEFT JOIN action_document_states AS ss ON ss.node_uuid = source.uuid AND ss.kind = 'expression'").
				Joins("LEFT JOIN action_document_versions AS sv ON sv.uuid = ss.effective_version_uuid")
			for _, term := range terms {
				like := "%" + escapeLike(term) + "%"
				q = q.Where("(COALESCE(r.opinion, '') LIKE ? OR source.expression_title LIKE ? OR COALESCE(NULLIF(TRIM(r.snapshot), ''), sv.markdown, '') LIKE ?)", like, like, like)
			}
		}
		return q
	}, offset, limit)
}

// ProfileCitationTargetIDs 选出指定用户作为引用作者的 Paper。
func (r *Repository) ProfileCitationTargetIDs(ctx context.Context, userUUID string, offset, limit int) ([]string, int, error) {
	return r.citationTargetIDs(ctx, func(q *gorm.DB) *gorm.DB {
		return q.Where("target.author_uuid = ?", userUUID)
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
