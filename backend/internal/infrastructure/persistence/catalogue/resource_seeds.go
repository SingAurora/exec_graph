package catalogue

import (
	"context"
	"strconv"
	"strings"

	"github.com/singaurora/exec-graph/backend/internal/shared/constants"
	"github.com/singaurora/exec-graph/backend/internal/shared/fault"
	"gorm.io/gorm"
)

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

// ProfileResourceNodeIDs 按资源选出个人主页当前页的种子节点，支持多词关键词筛选与表达排序。
func (r *Repository) ProfileResourceNodeIDs(ctx context.Context, userUUID, resource, keyword, sort string, offset, limit int) ([]string, int, error) {
	db := r.db.WithContext(ctx)
	terms := splitSearchTerms(keyword)
	switch resource {
	case "action":
		q := db.Table("action_nodes AS n").
			Joins("JOIN graphs g ON g.uuid = n.graph_uuid AND g.deleted_at IS NULL").
			Where("n.author_uuid = ?", userUUID)
		trimmed := strings.TrimSpace(strings.TrimPrefix(strings.TrimSpace(keyword), "#"))
		lowerCode := strings.ToLower(trimmed)
		exactNum, numErr := strconv.Atoi(trimmed)
		hasExactNum := numErr == nil && exactNum > 0
		if trimmed != "" {
			// 支持精确匹配 6 位节点编号或数字序号，否则按多词 AND 匹配客观行动正文。
			if hasExactNum {
				q = q.Where("(LOWER(n.node_code) = ? OR n.node_number = ? OR n.objective_markdown LIKE ?)", lowerCode, exactNum, "%"+escapeLike(trimmed)+"%")
			} else if len(terms) == 1 {
				q = q.Where("(LOWER(n.node_code) = ? OR n.objective_markdown LIKE ?)", lowerCode, "%"+escapeLike(terms[0])+"%")
			} else {
				for _, term := range terms {
					q = q.Where("n.objective_markdown LIKE ?", "%"+escapeLike(term)+"%")
				}
			}
		}
		var total int64
		if err := q.Count(&total).Error; err != nil {
			return nil, 0, err
		}
		if total == 0 {
			return []string{}, 0, nil
		}
		ordered := q.Select("n.uuid").Group("n.uuid")
		if trimmed != "" {
			if hasExactNum {
				ordered = ordered.Order(gorm.Expr("MAX(CASE WHEN LOWER(n.node_code) = ? OR n.node_number = ? THEN 0 ELSE 1 END) ASC", lowerCode, exactNum))
			} else if len(terms) == 1 {
				ordered = ordered.Order(gorm.Expr("MAX(CASE WHEN LOWER(n.node_code) = ? THEN 0 ELSE 1 END) ASC", lowerCode))
			}
		}
		rows, err := ordered.Order("MAX(n.created_at) DESC, n.uuid DESC").Offset(offset).Limit(limit).Rows()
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
	case "expression":
		q := db.Table("action_nodes AS n").
			Joins("JOIN graphs g ON g.uuid = n.graph_uuid AND g.deleted_at IS NULL").
			Joins("JOIN action_document_states s ON s.node_uuid = n.uuid AND s.kind = 'expression'").
			Joins("JOIN action_document_versions v ON v.uuid = s.effective_version_uuid").
			Where("n.author_uuid = ? AND TRIM(v.markdown) <> ''", userUUID)
		for _, term := range terms {
			like := "%" + escapeLike(term) + "%"
			trimmedNum := strings.TrimPrefix(term, "#")
			if num, err := strconv.Atoi(trimmedNum); err == nil && num > 0 {
				q = q.Where("(n.expression_title LIKE ? OR v.markdown LIKE ? OR g.title LIKE ? OR n.node_number = ?)", like, like, like, num)
			} else {
				q = q.Where("(n.expression_title LIKE ? OR v.markdown LIKE ? OR g.title LIKE ?)", like, like, like)
			}
		}
		var total int64
		if err := q.Distinct("n.uuid").Count(&total).Error; err != nil {
			return nil, 0, err
		}
		if total == 0 {
			return []string{}, 0, nil
		}
		ordered := q.Select("n.uuid").Group("n.uuid")
		switch sort {
		case "citations":
			ordered = ordered.Joins("LEFT JOIN action_references AS r ON r.source_node_uuid = n.uuid AND r.kind = 'citation'")
			if len(terms) > 0 {
				firstLike := "%" + escapeLike(terms[0]) + "%"
				ordered = ordered.Order(gorm.Expr("MAX(CASE WHEN n.expression_title LIKE ? THEN 0 ELSE 1 END) ASC, COUNT(DISTINCT r.uuid) DESC, MAX(n.created_at) DESC, n.uuid DESC", firstLike))
			} else {
				ordered = ordered.Order("COUNT(DISTINCT r.uuid) DESC, MAX(n.created_at) DESC, n.uuid DESC")
			}
		case "recent":
			citationActSub := `SELECT source_node_uuid AS node_uuid, MAX(created_at) AS active_at
				FROM action_references
				WHERE kind = 'citation'
				GROUP BY source_node_uuid`
			commentActSub := `SELECT expression_node_uuid AS node_uuid, MAX(created_at) AS active_at
				FROM expression_comments
				WHERE deleted_at IS NULL
				GROUP BY expression_node_uuid`
			likeActSub := `SELECT expression_node_uuid AS node_uuid, MAX(created_at) AS active_at
				FROM expression_likes
				GROUP BY expression_node_uuid`
			stanceActSub := `SELECT node_uuid, MAX(updated_at) AS active_at
				FROM expression_stances
				GROUP BY node_uuid`
			ordered = ordered.
				Joins("LEFT JOIN (" + citationActSub + ") r_act ON r_act.node_uuid = n.uuid").
				Joins("LEFT JOIN (" + commentActSub + ") c_act ON c_act.node_uuid = n.uuid").
				Joins("LEFT JOIN (" + likeActSub + ") l_act ON l_act.node_uuid = n.uuid").
				Joins("LEFT JOIN (" + stanceActSub + ") st_act ON st_act.node_uuid = n.uuid")
			activeExpr := "MAX(GREATEST(n.created_at, v.created_at, COALESCE(r_act.active_at, n.created_at), COALESCE(c_act.active_at, n.created_at), COALESCE(l_act.active_at, n.created_at), COALESCE(st_act.active_at, n.created_at))) DESC, MAX(n.created_at) DESC, n.uuid DESC"
			if len(terms) > 0 {
				firstLike := "%" + escapeLike(terms[0]) + "%"
				ordered = ordered.Order(gorm.Expr("MAX(CASE WHEN n.expression_title LIKE ? THEN 0 ELSE 1 END) ASC, "+activeExpr, firstLike))
			} else {
				ordered = ordered.Order(activeExpr)
			}
		default:
			if len(terms) > 0 {
				firstLike := "%" + escapeLike(terms[0]) + "%"
				ordered = ordered.Order(gorm.Expr("MAX(CASE WHEN n.expression_title LIKE ? THEN 0 ELSE 1 END) ASC, MAX(n.created_at) DESC, n.uuid DESC", firstLike))
			} else {
				ordered = ordered.Order("MAX(n.created_at) DESC, n.uuid DESC")
			}
		}
		rows, err := ordered.Offset(offset).Limit(limit).Rows()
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
