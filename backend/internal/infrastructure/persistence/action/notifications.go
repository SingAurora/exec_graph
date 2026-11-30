package action

import "github.com/singaurora/exec-graph/backend/internal/infrastructure/persistence/notification"

// NotifyExpressionPublished 向关注者分发新表达通知。
func (t *actionTransaction) NotifyExpressionPublished(nodeID string) error {
	return notification.WriteExpressionPublished(t.DB, nodeID)
}
