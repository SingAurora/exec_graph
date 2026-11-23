package action

import (
	notification "github.com/singaurora/exec-graph/backend/internal/infrastructure/persistence/notification"
)

// NotifyExpressionPublished 在表达发布事务内向关注者写入通知。
func (t *actionTransaction) NotifyExpressionPublished(nodeID string) error {
	return notification.WriteExpressionPublished(t.DB, nodeID)
}

// NotifyAgreementReplies 在行动发布事务内通知被回应的约定作者。
func (t *actionTransaction) NotifyAgreementReplies(nodeID string) error {
	return notification.WriteAgreementReplies(t.DB, nodeID)
}
