package problem

import (
	"context"

	notify "github.com/singaurora/exec-graph/backend/internal/application/notification"
	app "github.com/singaurora/exec-graph/backend/internal/application/problem"
	"github.com/singaurora/exec-graph/backend/internal/infrastructure/persistence/model"
)

// ListFollowed 读取关注话题，优先按未读更新顺序排列。
func (r *Repository) ListFollowed(ctx context.Context, user string, page, size int) (app.FollowedProblemPage, error) {
	db := r.db.WithContext(ctx)
	out := app.FollowedProblemPage{Items: []app.FollowedProblemView{}, Page: page, PageSize: size}
	base := db.Table("graph_problems AS p").
		Joins("JOIN problem_follows f ON f.problem_uuid = p.uuid AND f.user_uuid = ?", user).
		Joins("JOIN graphs g ON g.uuid = p.graph_uuid AND g.deleted_at IS NULL")
	if err := base.Count(&out.Total).Error; err != nil {
		return out, err
	}
	unread := db.Table("notifications AS n").
		Joins("JOIN graph_problems p ON p.uuid = n.problem_uuid").
		Select(`n.problem_uuid, MAX(n.id) AS latest_id,
			SUM(CASE WHEN n.type = ? THEN 1 ELSE 0 END) AS unread_answer_count,
			MAX(CASE WHEN n.type = ? AND n.node_uuid = p.best_node_uuid THEN 1 ELSE 0 END) AS best_updated,
			MAX(CASE WHEN n.type = ? THEN 1 ELSE 0 END) AS rule_updated`, notify.ProblemAnswerAccepted, notify.ProblemAnswerAccepted, notify.ProblemRuleUpdated).
		Where("n.recipient_uuid = ? AND n.read_at IS NULL AND n.type IN ?", user, []string{notify.ProblemAnswerAccepted, notify.ProblemRuleUpdated}).
		Group("n.problem_uuid")
	var rows []struct {
		model.GraphProblem
		UnreadAnswerCount int64
		BestUpdated       bool
		RuleUpdated       bool
		LatestUpdateUUID  string
	}
	err := base.
		Joins("LEFT JOIN (?) u ON u.problem_uuid = p.uuid", unread).
		Joins("LEFT JOIN notifications latest ON latest.id = u.latest_id").
		Select(`p.*, COALESCE(u.unread_answer_count, 0) AS unread_answer_count,
			COALESCE(u.best_updated, 0) AS best_updated, COALESCE(u.rule_updated, 0) AS rule_updated,
			COALESCE(latest.uuid, '') AS latest_update_uuid`).
		Order("u.latest_id DESC, GREATEST(p.last_activity_at, p.updated_at) DESC, p.id DESC").
		Offset((page - 1) * size).Limit(size).Scan(&rows).Error
	if err != nil {
		return out, err
	}
	problems := make([]model.GraphProblem, 0, len(rows))
	for _, row := range rows {
		problems = append(problems, row.GraphProblem)
	}
	views, err := hydrateProblems(db, problems, false)
	if err != nil {
		return out, err
	}
	for index, view := range views {
		row := rows[index]
		out.Items = append(out.Items, app.FollowedProblemView{
			ProblemView: view, UnreadAnswerCount: row.UnreadAnswerCount, BestUpdated: row.BestUpdated,
			RuleUpdated: row.RuleUpdated, LatestUpdateUUID: row.LatestUpdateUUID,
		})
	}
	out.HasMore = int64(page*size) < out.Total
	return out, nil
}
