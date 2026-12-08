package catalogue

import (
	"context"

	"github.com/singaurora/exec-graph/backend/internal/shared/fault"
	"gorm.io/gorm"
)

// FeedNodeIDs 只选出内容流一页的具体节点，支持按表达标题与正文过滤，以及 recent / citations / latest 排序。
func (r *Repository) FeedNodeIDs(ctx context.Context, kind, keyword, sort string, offset, limit int) ([]string, int, error) {
	var total int64
	var ids []string
	switch kind {
	case "expressions":
		base := r.db.WithContext(ctx).Table("action_nodes AS n").
			Joins("JOIN graphs g ON g.uuid = n.graph_uuid AND g.deleted_at IS NULL").
			Joins("JOIN action_document_states s ON s.node_uuid = n.uuid AND s.kind = 'expression'").
			Joins("JOIN action_document_versions v ON v.uuid = s.effective_version_uuid").
			Where("TRIM(v.markdown) <> ''")
		terms := splitSearchTerms(keyword)
		for _, term := range terms {
			like := "%" + escapeLike(term) + "%"
			base = base.Where("(n.expression_title LIKE ? OR v.markdown LIKE ?)", like, like)
		}
		if err := base.Distinct("n.uuid").Count(&total).Error; err != nil {
			return nil, 0, err
		}
		ordered := base.Select("n.uuid").Group("n.uuid")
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
			// 近期活跃综合节点发布、版本修订、新增引用、评论、点赞与表态时间。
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
		return nil, 0, fault.New(fault.Invalid, "内容流类型不合法")
	}
}
