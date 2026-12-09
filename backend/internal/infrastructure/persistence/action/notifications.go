package action

import "github.com/singaurora/exec-graph/backend/internal/infrastructure/persistence/notification"

// NotifyCitationsPublished 向关注新增引用作者的用户分发引用通知。
func (t *actionTransaction) NotifyCitationsPublished(nodeID string) error {
	return notification.WriteCitationsPublished(t.DB, nodeID)
}
