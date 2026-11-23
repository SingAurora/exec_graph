// Package notification 持久化关注通知并负责发布时 fan-out。
package notification

import (
	"context"
	"strings"
	"time"

	appcatalogue "github.com/singaurora/exec-graph/backend/internal/application/catalogue"
	app "github.com/singaurora/exec-graph/backend/internal/application/notification"
	mediacatalogue "github.com/singaurora/exec-graph/backend/internal/infrastructure/persistence/catalogue"
	"github.com/singaurora/exec-graph/backend/internal/infrastructure/persistence/model"
	"github.com/singaurora/exec-graph/backend/internal/shared/fault"
	"github.com/singaurora/exec-graph/backend/internal/shared/id"
	"github.com/singaurora/exec-graph/backend/internal/shared/timezone"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

// Repository 提供通知读写。
type Repository struct{ db *gorm.DB }

// New 注入数据库。
func New(db *gorm.DB) *Repository { return &Repository{db: db} }

// List 读取当前用户的通知并返回未读总数。
func (r *Repository) List(ctx context.Context, recipient, filter string, page, size int) (app.Page, error) {
	out := app.Page{Items: []app.View{}, Page: page, PageSize: size}
	base := r.db.WithContext(ctx).Model(&model.Notification{}).Where("recipient_uuid = ?", recipient)
	if filter == "unread" {
		base = base.Where("read_at IS NULL")
	}
	if err := base.Count(&out.Total).Error; err != nil {
		return out, err
	}
	if err := r.db.WithContext(ctx).Model(&model.Notification{}).Where("recipient_uuid = ? AND read_at IS NULL", recipient).Count(&out.UnreadCount).Error; err != nil {
		return out, err
	}
	var unreadByType []struct {
		Type  string
		Count int64
	}
	if err := r.db.WithContext(ctx).Model(&model.Notification{}).Select("type, COUNT(*) AS count").Where("recipient_uuid = ? AND read_at IS NULL", recipient).Group("type").Scan(&unreadByType).Error; err != nil {
		return out, err
	}
	for _, row := range unreadByType {
		switch row.Type {
		case "expression_published":
			out.UnreadExpressionCount = row.Count
		case "agreement_reply":
			out.UnreadAgreementCount = row.Count
		}
	}
	var rows []model.Notification
	if err := base.Order("created_at DESC, id DESC").Offset((page - 1) * size).Limit(size).Find(&rows).Error; err != nil {
		return out, err
	}
	if len(rows) == 0 {
		return out, nil
	}
	actorIDs := make([]string, 0, len(rows))
	for _, row := range rows {
		actorIDs = append(actorIDs, row.ActorUUID)
	}
	var users []model.User
	if err := r.db.WithContext(ctx).Where("uuid IN ?", actorIDs).Find(&users).Error; err != nil {
		return out, err
	}
	byID := make(map[string]model.User, len(users))
	for _, user := range users {
		byID[user.UUID] = user
	}
	for _, row := range rows {
		item := app.View{UUID: row.UUID, Type: row.Type, Read: row.ReadAt != nil, GraphUUID: row.GraphUUID, NodeUUID: row.NodeUUID, Title: row.Title, Excerpt: row.Excerpt, CreatedAt: timezone.InChina(row.CreatedAt)}
		if row.ExpressionVersionUUID != nil {
			item.ExpressionVersionUUID = *row.ExpressionVersionUUID
		}
		if row.SourceNodeUUID != nil {
			item.SourceNodeUUID = *row.SourceNodeUUID
		}
		if user := byID[row.ActorUUID]; user.UUID != "" {
			avatar := ""
			if value := mediacatalogue.MediaURL(user.AvatarAssetUUID); value != nil {
				avatar = *value
			}
			item.Actor = &appcatalogue.ProfileView{ID: user.UUID, Name: user.Name, Avatar: avatar}
		}
		out.Items = append(out.Items, item)
	}
	return out, nil
}

// SetRead 只更新当前用户自己的通知。
func (r *Repository) SetRead(ctx context.Context, recipient, notificationUUID string, read bool) error {
	var value any
	if read {
		value = time.Now().UTC()
	}
	result := r.db.WithContext(ctx).Model(&model.Notification{}).Where("uuid = ? AND recipient_uuid = ?", notificationUUID, recipient).Update("read_at", value)
	if result.Error != nil {
		return result.Error
	}
	if result.RowsAffected == 0 {
		return fault.New(fault.NotFound, "通知不存在")
	}
	return nil
}

// ReadAll 将当前用户全部未读通知标记为已读。
func (r *Repository) ReadAll(ctx context.Context, recipient string) error {
	return r.db.WithContext(ctx).Model(&model.Notification{}).Where("recipient_uuid = ? AND read_at IS NULL", recipient).Update("read_at", time.Now().UTC()).Error
}

// WriteExpressionPublished 向关注表达作者或图的用户分发新表达通知。
func WriteExpressionPublished(tx *gorm.DB, nodeID string) error {
	var node model.ActionNode
	if err := tx.Select("uuid", "graph_uuid", "expression_title", "objective_markdown").Where("uuid = ?", nodeID).Take(&node).Error; err != nil {
		return err
	}
	var state model.DocumentState
	if err := tx.Where("node_uuid = ? AND kind = ?", nodeID, "expression").Take(&state).Error; err != nil || state.EffectiveVersionUUID == nil {
		return nil
	}
	var version model.DocumentVersion
	if err := tx.Where("uuid = ?", *state.EffectiveVersionUUID).Take(&version).Error; err != nil {
		return err
	}
	if version.Mode != "update" || strings.TrimSpace(version.Markdown) == "" {
		return nil
	}
	recipients, err := recipientsFor(tx, version.ActorUUID, node.GraphUUID)
	if err != nil {
		return err
	}
	title := strings.TrimSpace(node.ExpressionTitle)
	if title == "" {
		title = firstLine(version.Markdown)
	}
	dedupe := "expression:" + version.UUID
	for _, recipient := range recipients {
		if recipient == version.ActorUUID {
			continue
		}
		// 已经是某条约定的回应时，不再重复生成普通新表达通知。
		var existing int64
		if err := tx.Model(&model.Notification{}).Where("recipient_uuid = ? AND node_uuid = ? AND type = ?", recipient, node.UUID, "agreement_reply").Count(&existing).Error; err != nil {
			return err
		}
		if existing > 0 {
			continue
		}
		if err := create(tx, model.Notification{RecipientUUID: recipient, ActorUUID: version.ActorUUID, Type: "expression_published", GraphUUID: node.GraphUUID, NodeUUID: node.UUID, ExpressionVersionUUID: &version.UUID, Title: limit(title, 120), Excerpt: limit(excerpt(version.Markdown), 240), DedupeKey: dedupe}); err != nil {
			return err
		}
	}
	return nil
}

// WriteAgreementReplies 把回应来源约定的事实通知给约定作者。
func WriteAgreementReplies(tx *gorm.DB, targetNodeID string) error {
	var target model.ActionNode
	if err := tx.Select("uuid", "graph_uuid", "author_uuid", "expression_title", "objective_markdown").Where("uuid = ?", targetNodeID).Take(&target).Error; err != nil {
		return err
	}
	var refs []model.ActionReference
	if err := tx.Where("target_node_uuid = ? AND agreement_status IN ?", targetNodeID, []string{"satisfied", "exception"}).Find(&refs).Error; err != nil {
		return err
	}
	for _, ref := range refs {
		if ref.AgreementVersionUUID == nil {
			continue
		}
		var agreement model.DocumentVersion
		if err := tx.Where("uuid = ?", *ref.AgreementVersionUUID).Take(&agreement).Error; err != nil {
			continue
		}
		recipient := agreement.ActorUUID
		if recipient == "" || recipient == target.AuthorUUID {
			continue
		}
		var state model.DocumentState
		if err := tx.Where("node_uuid = ? AND kind = ?", targetNodeID, "expression").Take(&state).Error; err != nil || state.EffectiveVersionUUID == nil {
			continue
		}
		var version model.DocumentVersion
		if err := tx.Where("uuid = ?", *state.EffectiveVersionUUID).Take(&version).Error; err != nil || version.Mode != "update" || strings.TrimSpace(version.Markdown) == "" {
			continue
		}
		title := strings.TrimSpace(target.ExpressionTitle)
		if title == "" {
			title = firstLine(version.Markdown)
		}
		if title == "" {
			title = "回应了约定"
		}
		dedupe := "agreement:" + targetNodeID + ":" + ref.SourceNodeUUID + ":" + *ref.AgreementVersionUUID
		if err := create(tx, model.Notification{RecipientUUID: recipient, ActorUUID: target.AuthorUUID, Type: "agreement_reply", GraphUUID: target.GraphUUID, NodeUUID: target.UUID, SourceNodeUUID: &ref.SourceNodeUUID, SourceAgreementVersionUUID: ref.AgreementVersionUUID, Title: limit(title, 120), Excerpt: limit(excerpt(version.Markdown), 240), DedupeKey: dedupe}); err != nil {
			return err
		}
	}
	return nil
}

func create(tx *gorm.DB, row model.Notification) error {
	row.UUID = id.New()
	row.CreatedAt = time.Now().UTC()
	return tx.Clauses(clause.OnConflict{Columns: []clause.Column{{Name: "recipient_uuid"}, {Name: "dedupe_key"}}, DoNothing: true}).Create(&row).Error
}

func recipientsFor(tx *gorm.DB, actor, graph string) ([]string, error) {
	var rows []struct{ UUID string }
	if err := tx.Raw("SELECT follower_uuid AS uuid FROM user_follows WHERE followed_user_uuid = ? UNION SELECT user_uuid AS uuid FROM graph_follows WHERE graph_uuid = ?", actor, graph).Scan(&rows).Error; err != nil {
		return nil, err
	}
	out := make([]string, 0, len(rows))
	for _, row := range rows {
		out = append(out, row.UUID)
	}
	return out, nil
}

func firstLine(markdown string) string {
	for _, line := range strings.Split(markdown, "\n") {
		line = strings.TrimSpace(strings.TrimLeft(line, "#"))
		line = strings.Trim(line, "*_` ")
		if line != "" {
			return line
		}
	}
	return ""
}

func excerpt(markdown string) string {
	line := firstLine(markdown)
	return line
}

func limit(value string, max int) string {
	runes := []rune(value)
	if len(runes) > max {
		runes = runes[:max]
	}
	return string(runes)
}
