package catalogue

import (
	"context"

	"github.com/singaurora/exec-graph/backend/internal/shared/fault"
)

// FeedNodeIDs 只选出内容流一页的具体节点。
func (r *Repository) FeedNodeIDs(ctx context.Context, kind string, offset, limit int) ([]string, int, error) {
	var total int64
	var ids []string
	switch kind {
	case "expressions":
		base := r.db.WithContext(ctx).Table("action_nodes AS n").
			Joins("JOIN graphs g ON g.uuid = n.graph_uuid AND g.deleted_at IS NULL").
			Joins("JOIN action_document_states s ON s.node_uuid = n.uuid AND s.kind = 'expression'").
			Joins("JOIN action_document_versions v ON v.uuid = s.effective_version_uuid").
			Where("TRIM(v.markdown) <> ''")
		if err := base.Count(&total).Error; err != nil {
			return nil, 0, err
		}
		rows, err := base.Select("n.uuid").Group("n.uuid").Order("MAX(n.created_at) DESC, n.uuid DESC").Offset(offset).Limit(limit).Rows()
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
